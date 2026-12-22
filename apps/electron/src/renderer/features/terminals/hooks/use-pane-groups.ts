import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MAX_ATTACHED, PANE_RESIZE_FALLBACK_SHARE, PANE_RESIZE_STEP_PX } from "../constants";
import { directionSign, isHorizontal, type PaneDirection } from "../pane-geometry";
import { closingNeighbor, groupOf, joinGroup, panelGroups, resizeGroup, type PanelSplit, type PanelTab, type StoredGroup } from "../panel-model";
import { useTerminalPanelStore } from "../panel-store";
import { useTerminalsScope } from "../scope";
import type { CloseTarget, LaunchRequest } from "../types";
import type { StageMeasure, TerminalActions } from "./use-terminal-actions";

export interface PaneGroupsOptions {
  /** Where the splits are remembered: a project id or a terminals page. */
  storageKey: string;
  tabs: readonly PanelTab[];
  activeId: string | null;
  /** Attach every pane of the visible split. */
  attachPanes: boolean;
  actions: TerminalActions;
  measureStage(): StageMeasure | null;
  requestFor(anchor: PanelTab | null): LaunchRequest;
}

const NO_GROUPS: StoredGroup[] = [];

/** Terminals arranged in splits, tmux-style: each group is a window, its tabs are the panes. */
export function usePaneGroups({ storageKey, tabs, activeId, attachPanes, actions, measureStage, requestFor }: PaneGroupsOptions) {
  const { sessions, ui } = useTerminalsScope();
  const attached = ui((state) => state.attached);
  const creating = ui((state) => state.creating);
  const stored = useTerminalPanelStore((state) => state.groups[storageKey]) ?? NO_GROUPS;
  const setStored = useTerminalPanelStore((state) => state.setGroups);
  const groups = useMemo(() => panelGroups(tabs, stored), [tabs, stored]);
  const activeGroup = groupOf(groups, activeId);
  const [closing, setClosing] = useState<readonly string[]>([]);

  const missing = (activeGroup?.tabs ?? []).filter((tab) => !attached.includes(tab.id)).map((tab) => tab.id);
  const missingKey = missing.join(",");
  useEffect(() => {
    if (attachPanes && missingKey) missingKey.split(",").forEach((id) => sessions.attach(id));
  }, [attachPanes, missingKey, sessions]);

  const latest = useRef({ groups, activeGroup, activeId, measureStage, requestFor });
  useEffect(() => {
    latest.current = { groups, activeGroup, activeId, measureStage, requestFor };
  });

  const split = useCallback(
    async (direction: PanelSplit): Promise<string | null> => {
      const anchor = latest.current.activeGroup?.tabs.find((tab) => tab.id === latest.current.activeId) ?? null;
      const id = await actions.launch(latest.current.requestFor(anchor));
      if (id && anchor) setStored(storageKey, joinGroup(latest.current.groups, anchor.id, id, direction));
      return id;
    },
    [actions, setStored, storageKey],
  );

  /** Moves the divider of the active pane; false when its split does not run in that direction. */
  const resizePane = useCallback(
    (direction: PaneDirection): boolean => {
      const { activeGroup: group, activeId: id, groups: current } = latest.current;
      if (!group || !id || group.tabs.length < 2 || isHorizontal(direction) !== (group.split === "row")) return false;
      const stage = latest.current.measureStage();
      const length = stage ? (group.split === "row" ? stage.width : stage.height) : 0;
      const step = length > 0 ? PANE_RESIZE_STEP_PX / length : PANE_RESIZE_FALLBACK_SHARE;
      setStored(storageKey, resizeGroup(current, id, step * directionSign(direction)));
      return true;
    },
    [setStored, storageKey],
  );

  const remove = useCallback(
    async (ids: readonly string[]) => {
      setClosing([]);
      for (const id of ids) await actions.remove(id, closingNeighbor(groupOf(latest.current.groups, id), id));
    },
    [actions],
  );

  const closeOthers = useCallback(() => {
    const { activeGroup: group, activeId: id } = latest.current;
    const others = (group?.tabs ?? []).map((tab) => tab.id).filter((candidate) => candidate !== id);
    if (others.every(actions.hasEnded)) void remove(others);
    else setClosing(others);
  }, [actions, remove]);

  return {
    groups,
    activeGroup,
    layout: activeGroup ? { panes: activeGroup.tabs.map((tab) => tab.id), split: activeGroup.split, shares: activeGroup.shares } : null,
    canSplit: !creating && (activeGroup?.tabs.length ?? 0) < MAX_ATTACHED,
    split,
    resizePane,
    remove,
    closeOthers,
    closingOthers: closing.length > 0 ? ({ ids: closing, title: null } satisfies CloseTarget) : null,
    cancelClosing: () => setClosing([]),
  };
}

export type PaneGroups = ReturnType<typeof usePaneGroups>;
