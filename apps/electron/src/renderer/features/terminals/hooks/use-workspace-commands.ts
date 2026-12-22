import type { TerminalInfo } from "@tesseract/protocol";
import { useKeyCommands } from "../../../app/shortcuts/command-bus";
import { useKeyContext } from "../../../app/shortcuts/context";
import { useBackToOrigin } from "../../../app/navigation";
import type { PanelSplit } from "../panel-model";
import { useOpenShellParam } from "./use-open-shell-param";
import { usePaneCommands } from "./use-pane-commands";
import type { PaneGroups } from "./use-pane-groups";

export interface WorkspaceCommandsOptions {
  ready: boolean;
  sessions: readonly TerminalInfo[] | null;
  stage: HTMLElement | null;
  selectedId: string | null;
  panes: PaneGroups;
  zoomed: boolean;
  setZoomed(zoomed: boolean): void;
  goTo(id: string): void;
  launchShell(): Promise<void>;
  split(direction: PanelSplit): Promise<void>;
  close(id: string): void;
}

/** Keyboard commands of the Shell and Terminals pages. */
export function useWorkspaceCommands(options: WorkspaceCommandsOptions): void {
  const { ready, sessions, stage, selectedId, panes, zoomed, setZoomed, goTo, launchShell, split, close } = options;
  const back = useBackToOrigin();
  const usable = ready && sessions !== null;
  useKeyContext("terminalOpen", usable && selectedId !== null);

  const openShell = () => {
    const shells = (sessions ?? []).filter((info) => info.kind === "shell" && info.state === "running");
    const shell = shells.find((info) => info.id === selectedId) ?? shells[0];
    if (shell) goTo(shell.id);
    else void launchShell();
  };
  const terminalFocused = () => Boolean(stage?.contains(document.activeElement)) && selectedId !== null;
  const splitPane = (direction: PanelSplit) => () => {
    if (panes.canSplit) void split(direction);
  };

  usePaneCommands(
    {
      root: () => stage,
      main: () => null,
      groups: panes.groups,
      activeGroup: panes.activeGroup,
      activeId: selectedId,
      zoomed,
      unzoom: () => setZoomed(false),
      toggleZoom: () => setZoomed(!zoomed && selectedId !== null),
      goTo,
      goToMain: () => undefined,
      resize: panes.resizePane,
      close: () => {
        if (selectedId) close(selectedId);
      },
      closeOthers: panes.closeOthers,
    },
    usable,
  );
  useKeyCommands(
    {
      shellOpen: () => {
        if (terminalFocused()) void launchShell();
        else openShell();
      },
      shellNew: () => void launchShell(),
      splitRight: splitPane("row"),
      splitDown: splitPane("column"),
    },
    usable,
  );
  useKeyCommands({ terminalToggle: () => back?.() });
  useOpenShellParam(usable, { open: openShell, new: () => void launchShell() });
}
