import type { TerminalInfo } from "@tesseract/protocol";
import { useCallback, useMemo, useRef, useState } from "react";
import { useScheme } from "../../../app/scheme";
import { bannerFor, kindIcon, runningCount, stateBadge } from "../model";
import { useTerminalsScope } from "../scope";
import type { BannerAction, CloseTarget, LiveSession, SessionRowModel } from "../types";
import { xtermTheme } from "../xterm-options";
import { listTabs, type PanelSplit } from "../panel-model";
import { useElementSize } from "./use-element-size";
import { useNow } from "./use-now";
import { usePaneFocus } from "./use-pane-focus";
import { usePaneGroups } from "./use-pane-groups";
import { useSessionContext } from "./use-session-context";
import { useSplitLayout } from "./use-split-layout";
import { useTerminalActions } from "./use-terminal-actions";
import { useTerminalMenus } from "./use-terminal-menus";
import { useTerminalsList } from "./use-terminals-list";
import { useTerminalsParams } from "./use-terminals-params";
import { useWorkspaceCommands } from "./use-workspace-commands";

export interface TerminalsWorkspaceOptions {
  titleOf(info: TerminalInfo): string;
  rowOf(info: TerminalInfo, nowMs: number, live: LiveSession | undefined): SessionRowModel;
}

const placeholderInfo = (id: string): TerminalInfo => ({
  id,
  kind: "shell",
  projectId: null,
  title: "",
  cwd: "",
  pid: null,
  cols: 0,
  rows: 0,
  state: "running",
  exitCode: null,
  createdAt: "",
});

export function useTerminalsWorkspace({ titleOf, rowOf }: TerminalsWorkspaceOptions) {
  const { ui, groupsKey } = useTerminalsScope();
  const ready = useSessionContext();
  const list = useTerminalsList();
  const now = useNow();
  const scheme = useScheme();

  const selectedId = ui((state) => state.selectedId);
  const [zoomRequested, setZoomed] = useState(false);
  const zoomed = zoomRequested && selectedId !== null;
  const layout = useSplitLayout(zoomed);
  const attached = ui((state) => state.attached);
  const live = ui((state) => state.live);
  const creating = ui((state) => state.creating);
  const confirmId = ui((state) => state.confirmId);
  const setConfirmId = ui((state) => state.setConfirmId);
  const diffOpen = ui((state) => state.diffOpen);
  const setDiffOpen = ui((state) => state.setDiffOpen);

  const [stageRef, stageSize, stage] = useElementSize<HTMLDivElement>();
  const stageSizeRef = useRef(stageSize);
  stageSizeRef.current = stageSize;
  const measureStage = useCallback(() => stageSizeRef.current, []);
  const actions = useTerminalActions(list.sessions, measureStage);
  useTerminalsParams(actions, ready);

  const sessions = list.sessions;
  const rows = useMemo(() => sessions?.map((info) => rowOf(info, now, live[info.id])) ?? null, [sessions, rowOf, now, live]);
  const tabs = useMemo(() => listTabs(sessions), [sessions]);
  const panes = usePaneGroups({
    storageKey: groupsKey,
    tabs,
    activeId: selectedId,
    attachPanes: ready && selectedId !== null && attached.includes(selectedId),
    actions,
    measureStage,
    requestFor: (anchor) => ({ kind: anchor?.kind ?? "shell", projectId: sessions?.find((info) => info.id === anchor?.id)?.projectId ?? null }),
  });
  const { focusTerminal } = usePaneFocus(selectedId && attached.includes(selectedId) ? selectedId : null);
  const count = sessions ? runningCount(sessions) : 0;

  const selectedLive = selectedId ? (live[selectedId] ?? null) : null;
  const selectedInfo = selectedId ? (sessions?.find((info) => info.id === selectedId) ?? placeholderInfo(selectedId)) : null;
  const toolbarSession = useMemo(() => {
    if (!selectedInfo || !selectedLive) return null;
    return {
      icon: kindIcon(selectedInfo.kind),
      title: titleOf(selectedInfo),
      subtitle: selectedLive.title || selectedInfo.cwd || null,
      badge: stateBadge(selectedLive.state, selectedLive.exitCode),
      ended: selectedLive.state === "exited",
    };
  }, [selectedInfo, selectedLive, titleOf]);

  const menus = useTerminalMenus(selectedLive ? selectedId : null, selectedLive);
  const banner = bannerFor(selectedLive);

  const onBannerAction = useCallback(
    (action: BannerAction) => {
      if (!selectedId) return;
      if (action === "restart") actions.restart(selectedId);
      else actions.reconnect(selectedId);
    },
    [actions, selectedId],
  );

  const confirmInfo = confirmId ? (sessions?.find((info) => info.id === confirmId) ?? placeholderInfo(confirmId)) : null;

  const goTo = useCallback(
    (id: string) => {
      if (id !== ui.getState().selectedId) actions.select(id);
      focusTerminal(id);
    },
    [actions, focusTerminal, ui],
  );
  const launchShell = async () => {
    const id = await actions.launch({ kind: "shell", projectId: null });
    if (id) focusTerminal(id);
  };
  const split = async (direction: PanelSplit) => {
    setZoomed(false);
    const id = await panes.split(direction);
    if (id) focusTerminal(id);
  };
  const removePanes = async (ids: readonly string[]) => {
    setZoomed(false);
    await panes.remove(ids);
  };

  useWorkspaceCommands({ ready, sessions, stage, selectedId, panes, zoomed, setZoomed, goTo, launchShell, split, close: actions.requestClose });

  return {
    layout,
    stageLayout: zoomed ? null : panes.layout,
    canSplit: panes.canSplit,
    split: (direction: PanelSplit) => void split(direction),
    zoomed,
    activate: (id: string) => {
      if (id !== selectedId) actions.select(id);
    },
    unzoom: () => {
      setZoomed(false);
      focusTerminal();
    },
    rows,
    count,
    creating,
    selectedId,
    attached,
    toolbarVisible: toolbarSession !== null || !layout.docked,
    toolbarSession,
    diff: toolbarSession && selectedInfo?.projectId ? { projectId: selectedInfo.projectId, open: diffOpen, setOpen: setDiffOpen } : null,
    menus,
    banner,
    onBannerAction,
    background: xtermTheme(scheme).background ?? "",
    stageRef,
    actions,
    confirm: panes.closingOthers ?? (confirmInfo ? ({ ids: [confirmInfo.id], title: titleOf(confirmInfo) } satisfies CloseTarget) : null),
    confirmClose: (ids: readonly string[]) => void removePanes(ids),
    cancelConfirm: () => {
      setConfirmId(null);
      panes.cancelClosing();
    },
  };
}

export type TerminalsWorkspace = ReturnType<typeof useTerminalsWorkspace>;
