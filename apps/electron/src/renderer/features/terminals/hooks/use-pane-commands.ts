import { flushSync } from "react-dom";
import { useKeyCommands } from "../../../app/shortcuts/command-bus";
import { useKeymapSettings } from "../../../app/shortcuts/use-keymap";
import { currentPlatform } from "../../../app/runtime";
import { cycle, type CycleStep } from "../../../lib/cycle";
import { MAIN_PANE_ID } from "../constants";
import { controlByte } from "../control-byte";
import { focusedTerminal, paneRects } from "../pane-dom";
import { neighborPane, type PaneDirection } from "../pane-geometry";
import type { PanelGroup } from "../panel-model";
import { useTerminalsScope } from "../scope";

export interface PaneCommandTarget {
  /** Holds the terminal panes, and `main` when there is one. */
  root(): HTMLElement | null;
  /** The part beside the terminals that also takes the keyboard (the chat). */
  main(): HTMLElement | null;
  groups: readonly PanelGroup[];
  activeGroup: PanelGroup | null;
  activeId: string | null;
  zoomed: boolean;
  unzoom(): void;
  toggleZoom(): void;
  /** Selects a terminal and gives it the keyboard. */
  goTo(id: string): void;
  goToMain(): void;
  resize(direction: PaneDirection): void;
  close(): void;
  closeOthers(): void;
}

/** The tmux-like commands shared by the terminal panel and the terminals pages. */
export function usePaneCommands(target: PaneCommandTarget, enabled: boolean): void {
  const { sessions } = useTerminalsScope();
  const { keyPrefix } = useKeymapSettings();
  const { groups, activeGroup, activeId } = target;

  const move = (direction: PaneDirection) => () => {
    if (target.zoomed) flushSync(target.unzoom);
    const focused = focusedTerminal(target.root());
    if (!focused && !target.main()) {
      if (activeId) target.goTo(activeId);
      return;
    }
    const rects = paneRects(target.root(), target.main(), activeGroup?.tabs.map((tab) => tab.id) ?? []);
    const next = neighborPane(rects, focused ?? MAIN_PANE_ID, direction);
    if (next === MAIN_PANE_ID) target.goToMain();
    else if (next) target.goTo(focused || !activeId ? next : activeId);
  };
  const step = (by: CycleStep) => () => {
    const next = cycle(groups.map((group) => group.id), activeGroup?.id ?? null, by);
    const group = groups.find((candidate) => candidate.id === next);
    if (group) target.goTo(group === activeGroup && activeId ? activeId : group.id);
  };
  const resize = (direction: PaneDirection) => () => {
    if (target.zoomed) target.unzoom();
    target.resize(direction);
  };
  const sendPrefix = () => {
    const byte = controlByte(keyPrefix, currentPlatform());
    if (byte) sessions.get(focusedTerminal(target.root()))?.link.input(byte);
  };

  useKeyCommands(
    {
      paneLeft: move("left"),
      paneDown: move("down"),
      paneUp: move("up"),
      paneRight: move("right"),
      resizeLeft: resize("left"),
      resizeDown: resize("down"),
      resizeUp: resize("up"),
      resizeRight: resize("right"),
      paneZoom: target.toggleZoom,
      paneClose: target.close,
      paneCloseOthers: target.closeOthers,
      terminalNext: step(1),
      terminalPrevious: step(-1),
      sendPrefix,
    },
    enabled,
  );
}
