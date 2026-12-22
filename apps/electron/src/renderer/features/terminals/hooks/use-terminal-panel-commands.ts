import { useKeyCommands } from "../../../app/shortcuts/command-bus";
import { useKeyContext } from "../../../app/shortcuts/context";
import { PANE_RESIZE_STEP_PX } from "../constants";
import { directionSign, isHorizontal, type PaneDirection } from "../pane-geometry";
import { clampPanelSize, type PanelPlacement, type PanelSplit } from "../panel-model";
import type { ProjectTerminalPanel } from "./use-project-terminal-panel";
import { usePaneCommands } from "./use-pane-commands";

/** Keyboard commands of the terminal panel docked in a chat or a project. */
export function useTerminalPanelCommands(panel: ProjectTerminalPanel, enabled: boolean): void {
  const shown = panel.open && panel.zoom !== "main";
  useKeyContext("terminalOpen", enabled && shown && panel.activeId !== null);

  const split = (direction: PanelSplit, placement: PanelPlacement) => () => {
    if (panel.open) {
      if (panel.canSplit) panel.split(direction);
      return;
    }
    panel.setPlacement(placement);
    panel.show();
  };

  const resize = (direction: PaneDirection) => {
    if (!panel.open || (panel.terminalFocused() && panel.resizePane(direction))) return;
    if (isHorizontal(direction) !== (panel.placement === "right")) return;
    panel.setSize(clampPanelSize(panel.size - directionSign(direction) * PANE_RESIZE_STEP_PX, panel.bounds));
  };

  usePaneCommands(
    {
      root: () => (panel.open ? panel.dock : null),
      main: () => panel.mainRef.current,
      groups: panel.open ? panel.groups : [],
      activeGroup: panel.open ? panel.activeGroup : null,
      activeId: panel.open ? panel.activeId : null,
      zoomed: panel.zoom !== null,
      unzoom: panel.dropZoom,
      toggleZoom: () => {
        if (panel.zoom) panel.unzoom();
        else if (panel.open) panel.setZoom(panel.terminalFocused() ? "terminal" : "main");
      },
      goTo: panel.goTo,
      goToMain: panel.goToMain,
      resize,
      close: () => {
        if (panel.terminalFocused()) panel.kill();
        else if (panel.open) panel.hide();
      },
      closeOthers: () => {
        if (panel.open) panel.closeOthers();
      },
    },
    enabled,
  );

  useKeyCommands(
    {
      shellOpen: () => {
        if (panel.terminalFocused()) panel.launch("shell");
        else panel.openKind("shell");
      },
      shellNew: () => panel.launch("shell"),
      terminalToggle: () => {
        if (shown) panel.hide();
        else panel.show();
      },
      splitRight: split("row", "right"),
      splitDown: split("column", "bottom"),
    },
    enabled,
  );
}
