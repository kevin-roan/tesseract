import type { TerminalKind } from "@tesseract/protocol";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useScheme } from "../../../app/scheme";
import { PANEL_SIZE } from "../constants";
import { bannerFor } from "../model";
import { focusedTerminal, ownsKeyboard } from "../pane-dom";
import { clampPanelSize, panelBounds, panelTabs, type PanelPlacement, type PanelSplit } from "../panel-model";
import { useTerminalPanelStore } from "../panel-store";
import { useTerminalsScope } from "../scope";
import type { BannerAction, CloseTarget } from "../types";
import { xtermTheme } from "../xterm-options";
import { useElementSize } from "./use-element-size";
import { usePaneFocus } from "./use-pane-focus";
import { usePaneGroups } from "./use-pane-groups";
import { useSessionContext } from "./use-session-context";
import { useTerminalActions } from "./use-terminal-actions";
import { useTerminalMenus } from "./use-terminal-menus";
import { useTerminalPanelCommands } from "./use-terminal-panel-commands";
import { useTerminalsList } from "./use-terminals-list";

/** What fills the dock: the terminal pane alone, or the page beside the panel. */
export type PanelZoom = "terminal" | "main";

export function useProjectTerminalPanel(projectId: string, active = true) {
  const { ui } = useTerminalsScope();
  const ready = useSessionContext();
  const list = useTerminalsList();
  const scheme = useScheme();

  const open = useTerminalPanelStore((state) => state.openProjects.includes(projectId));
  const placement = useTerminalPanelStore((state) => state.placement);
  // Sizes persisted before a placement existed have no entry for it.
  const storedSize = useTerminalPanelStore((state) => state.sizes[state.placement] ?? PANEL_SIZE[state.placement].default);
  const listHidden = useTerminalPanelStore((state) => state.listHidden);
  const setListHidden = useTerminalPanelStore((state) => state.setListHidden);
  const setOpen = useTerminalPanelStore((state) => state.setOpen);
  const setStoredPlacement = useTerminalPanelStore((state) => state.setPlacement);
  const setStoredSize = useTerminalPanelStore((state) => state.setSize);
  const selectedId = ui((state) => state.selectedId);
  const attached = ui((state) => state.attached);
  const live = ui((state) => state.live);
  const creating = ui((state) => state.creating);
  const confirmId = ui((state) => state.confirmId);
  const setConfirmId = ui((state) => state.setConfirmId);

  const [dockRef, dockSize, dock] = useElementSize<HTMLDivElement>();
  const mainRef = useRef<HTMLDivElement>(null);
  const [stageRef, stageSize] = useElementSize<HTMLDivElement>();
  const stageSizeRef = useRef(stageSize);
  stageSizeRef.current = stageSize;
  const measureStage = useCallback(() => stageSizeRef.current, []);
  const actions = useTerminalActions(list.sessions, measureStage);

  const tabs = useMemo(() => panelTabs(list.sessions, projectId), [list.sessions, projectId]);
  const activeId = tabs.some((tab) => tab.id === selectedId) ? selectedId : (tabs[0]?.id ?? null);
  const needsAttach = activeId !== null && (activeId !== selectedId || !attached.includes(activeId));
  const panes = usePaneGroups({
    storageKey: projectId,
    tabs,
    activeId,
    attachPanes: open && ready && !needsAttach,
    actions,
    measureStage,
    requestFor: (anchor) => ({ kind: anchor?.kind ?? "shell", projectId }),
  });
  const { groups, activeGroup, split: splitPane } = panes;

  useEffect(() => {
    if (open && ready && needsAttach && activeId) actions.select(activeId);
  }, [open, ready, needsAttach, activeId, actions]);

  const [zoomed, setZoomed] = useState<{ projectId: string; area: PanelZoom } | null>(null);
  const zoom = open && zoomed?.projectId === projectId && (zoomed.area === "main" || activeId) ? zoomed.area : null;
  const unzoom = useCallback(() => setZoomed(null), []);
  const { focusTerminal, focusMain } = usePaneFocus(open && zoom !== "main" && !needsAttach ? activeId : null, mainRef);
  const goToMain = useCallback(() => {
    setZoomed((current) => (current?.area === "main" ? current : null));
    focusMain();
  }, [focusMain]);

  const hide = useCallback(() => {
    setOpen(projectId, false);
    setZoomed(null);
    focusMain();
  }, [focusMain, projectId, setOpen]);

  const known = useRef<{ projectId: string; ids: string[] }>({ projectId, ids: [] });
  const loaded = list.sessions !== null;
  useEffect(() => {
    if (!loaded) return;
    const before = known.current;
    const ids = tabs.map((tab) => tab.id);
    const gone = before.projectId === projectId ? before.ids.filter((id) => !ids.includes(id)) : [];
    // A list fetched before a terminal was created misses it for a moment; its session is still live.
    if (gone.some((id) => live[id] && live[id].state !== "exited")) return;
    known.current = { projectId, ids };
    if (gone.length === 0) return;
    setZoomed(null);
    if (!open || tabs.length > 0) return;
    setOpen(projectId, false);
    if (active && ownsKeyboard(dock)) focusMain();
  }, [active, dock, focusMain, live, loaded, open, projectId, setOpen, tabs]);

  const latest = useRef({ tabs, activeId });
  latest.current = { tabs, activeId };

  const activate = useCallback(
    (id: string) => {
      if (id !== latest.current.activeId) actions.select(id);
    },
    [actions],
  );

  const launch = useCallback(
    async (kind: TerminalKind) => {
      setOpen(projectId, true);
      setZoomed((current) => (current?.area === "main" ? null : current));
      const id = await actions.launch({ kind, projectId });
      if (id) focusTerminal(id);
    },
    [actions, focusTerminal, projectId, setOpen],
  );

  const goTo = useCallback(
    (id: string) => {
      setOpen(projectId, true);
      setZoomed((current) => (current?.area === "main" ? null : current));
      activate(id);
      focusTerminal(id);
    },
    [activate, focusTerminal, projectId, setOpen],
  );

  const openKind = useCallback(
    (kind: TerminalKind) => {
      const { tabs: current, activeId: selected } = latest.current;
      const existing = current.find((tab) => tab.id === selected && tab.kind === kind) ?? current.find((tab) => tab.kind === kind);
      if (existing) goTo(existing.id);
      else void launch(kind);
    },
    [goTo, launch],
  );

  /** Shows the panel with the keyboard in the terminal it had. */
  const show = useCallback(() => {
    const { activeId: selected } = latest.current;
    if (selected) goTo(selected);
    else void launch("shell");
  }, [goTo, launch]);

  const split = useCallback(
    async (direction: PanelSplit) => {
      setZoomed(null);
      const id = await splitPane(direction);
      if (id) focusTerminal(id);
    },
    [focusTerminal, splitPane],
  );

  const available = dockSize ? (placement !== "bottom" ? dockSize.width : dockSize.height) : null;
  const bounds = panelBounds(placement, available);
  const size = clampPanelSize(storedSize, bounds);
  const setSize = useCallback((next: number) => setStoredSize(placement, next), [placement, setStoredSize]);

  const selectedLive = activeId ? (live[activeId] ?? null) : null;
  const menus = useTerminalMenus(selectedLive ? activeId : null, selectedLive);

  const onBannerAction = useCallback(
    (action: BannerAction) => {
      if (!activeId) return;
      if (action === "restart") actions.restart(activeId);
      else actions.reconnect(activeId);
    },
    [actions, activeId],
  );

  const confirmTab = tabs.find((tab) => tab.id === confirmId);
  const terminalFocused = useCallback(() => focusedTerminal(dock) !== null, [dock]);

  const panel = {
    open,
    placement,
    size,
    bounds,
    listHidden,
    tabs,
    groups,
    activeId,
    activeGroup,
    layout: zoom === "terminal" ? null : panes.layout,
    canSplit: panes.canSplit,
    zoom,
    attached,
    creating,
    dock,
    dockRef,
    mainRef,
    stageRef,
    background: xtermTheme(scheme).background ?? "",
    banner: bannerFor(selectedLive),
    contextMenu: menus.context,
    confirm: panes.closingOthers ?? (confirmTab ? ({ ids: [confirmTab.id], title: confirmTab.label } satisfies CloseTarget) : null),
    confirmClose: (ids: readonly string[]) => void panes.remove(ids),
    actions,
    openKind,
    launch: (kind: TerminalKind) => void launch(kind),
    split: (direction: PanelSplit) => void split(direction),
    activate,
    goTo,
    goToMain,
    show,
    kill: () => {
      if (activeId) actions.requestClose(activeId);
    },
    closeOthers: panes.closeOthers,
    hide,
    unzoom: () => {
      setZoomed(null);
      if (zoom === "main") focusMain();
      else focusTerminal();
    },
    dropZoom: unzoom,
    setZoom: (area: PanelZoom) => setZoomed({ projectId, area }),
    terminalFocused,
    resizePane: panes.resizePane,
    setPlacement: (next: PanelPlacement) => setStoredPlacement(next),
    setSize,
    toggleList: () => {
      setListHidden(!listHidden);
      focusTerminal();
    },
    onBannerAction,
    cancelConfirm: () => {
      setConfirmId(null);
      panes.cancelClosing();
    },
  };
  useTerminalPanelCommands(panel, active && projectId !== "");
  return panel;
}

export type ProjectTerminalPanel = ReturnType<typeof useProjectTerminalPanel>;
