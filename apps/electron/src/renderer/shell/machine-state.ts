import { closeCommandPalette } from "../app/palette/store";
import { resetAgentsUi } from "../features/agents/store";
import { useBrainActivity } from "../features/brain/activity-store";
import { filesStore } from "../features/files/store";
import { useChatFilters } from "../features/overview/chats-store";
import { stopSpeech } from "../features/speech";
import { projectTerminalSessions, useProjectTerminalsUi } from "../features/terminals/project-scope";
import { terminalSessions } from "../features/terminals/sessions";
import { useTerminalsUi } from "../features/terminals/store";
import { useVerdictDialog } from "../features/verdicts/dialog-store";
import { useChatSelection } from "../features/verdicts/selection-store";
import { useComposerProject } from "./hooks/use-composer-project";
import { resetHistoryNav } from "./hooks/use-history-nav";

/** Drops every selection, filter and draft that points at runs, projects or terminals of the machine being left. */
export function resetMachineState(): void {
  closeCommandPalette();
  stopSpeech();
  resetAgentsUi();
  useBrainActivity.getState().reset();
  useChatFilters.getState().clearFilters();
  useChatSelection.getState().clear();
  useVerdictDialog.getState().close();
  useComposerProject.getState().setProjectId(null);
  filesStore.clearFilters();
  terminalSessions.disposeAll();
  useTerminalsUi.getState().reset();
  projectTerminalSessions.disposeAll();
  useProjectTerminalsUi.getState().reset();
  resetHistoryNav();
}
