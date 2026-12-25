import { useKeyCommands } from "../../../app/shortcuts/command-bus";
import { useKeyContext } from "../../../app/shortcuts/context";
import { useOpenChatWindow } from "../../../features/agents/hooks/use-chat-window";
import type { ProjectTerminalPanel } from "../../../features/terminals/hooks/use-project-terminal-panel";
import type { ConversationModel } from "./use-conversation";

export interface ConversationCommandsOptions {
  model: Pick<ConversationModel, "run" | "header">;
  panel: ProjectTerminalPanel;
  /** Null when the chat has no project whose changes could be shown. */
  diff: { open: boolean; setOpen(open: boolean): void } | null;
  /** The chat lives on another client than the window's, which a chat window could not reach. */
  scoped: boolean;
  enabled: boolean;
}

/** Keyboard commands of the chat on screen; clearing it belongs to its composer (use-clear-chat.ts). */
export function useConversationCommands({ model, panel, diff, scoped, enabled }: ConversationCommandsOptions): void {
  const { run, header } = model;
  const openWindow = useOpenChatWindow();
  useKeyContext("chatOpen", enabled);

  const toggleDiff = () => {
    if (!diff) return;
    diff.setOpen(!diff.open);
    if (!diff.open) panel.dropZoom();
    else if (!panel.terminalFocused()) panel.goToMain();
  };

  useKeyCommands(
    {
      chatFocusComposer: () => {
        diff?.setOpen(false);
        panel.goToMain();
      },
      chatDiff: toggleDiff,
      chatStop: () => {
        if (header.actions.stop && !header.stopping) header.requestStop();
      },
      chatFork: () => header.fork?.(),
      chatHandoff: () => header.handoff?.(),
      chatArchive: () => {
        if (header.actions.archive) header.manage("archive");
        else if (header.actions.unarchive) header.manage("unarchive");
      },
      chatOpenWindow: () => {
        if (run && !scoped) void openWindow(run.id);
      },
    },
    enabled,
  );
}
