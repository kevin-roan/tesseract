import { useEffect, useMemo } from "react";
import { useParams } from "react-router";
import { useIncognitoRoot } from "../../app/incognito";
import { useKeyCommands } from "../../app/shortcuts/command-bus";
import { useAgentEvents } from "../../features/agents/hooks/use-agent-events";
import { useAgentProjects } from "../../features/agents/hooks/use-agent-runs";
import { useAgentAttachments } from "../../features/agents/hooks/use-attachments";
import { useDraftChoice } from "../../features/agents/hooks/use-draft-choice";
import { useFileMentions } from "../../features/agents/hooks/use-file-mentions";
import { useSlashCommands } from "../../features/agents/hooks/use-slash-commands";
import { useStartRun } from "../../features/agents/hooks/use-start-run";
import { projectOptions } from "../../features/agents/model";
import { useQuickRunsStore } from "../../features/agents/quick-runs-store";
import { withAppCommands } from "../../features/agents/slash-commands";
import { useAgentsUi } from "../../features/agents/store";
import { useNewChatBrain } from "../../features/brain/hooks/use-brain-draft";
import { useBrainEvents } from "../../features/brain/hooks/use-brain-events";
import { useVoiceHost } from "../../features/voice";
import { ipc } from "../../lib/ipc";
import { useChatSwitching } from "../../shell/hooks/use-chat-switching";
import { useWindowState } from "../../shell/hooks/use-window-state";

export function useFloatingChat() {
  const { runId } = useParams();
  const ui = useAgentsUi();
  const { collapsed } = useWindowState();
  const { projects } = useAgentProjects();
  const runner = useStartRun();
  const attachments = useAgentAttachments();
  const brain = useNewChatBrain();
  const fileMentions = useFileMentions(ui.draft.projectId);
  const agentChoice = useDraftChoice();
  const claudeCommands = useSlashCommands(ui.draft.projectId, agentChoice.choice?.agent ?? null);
  const slashCommands = useMemo(() => withAppCommands(claudeCommands), [claudeCommands]);
  useAgentEvents();
  useBrainEvents();
  useIncognitoRoot();
  useVoiceHost();

  useEffect(() => {
    const state = useAgentsUi.getState();
    if (runId) state.select(runId);
    else if (state.view !== "conversation") state.openNew();
  }, [runId]);

  useEffect(() => {
    const state = useAgentsUi.getState();
    if (!collapsed && state.view === "new") state.openNew();
  }, [collapsed]);

  const conversationId = ui.view === "conversation" ? ui.selectedRunId : null;
  useChatSwitching(ui.select, conversationId !== null);
  useKeyCommands({ newConversation: () => ui.openNew() });

  const setCollapsed = (next: boolean) => void ipc.window.setFloatingCollapsed(next).catch(() => undefined);
  const openInMain = (id: string) => void ipc.window.openInMain(id).catch(() => undefined);

  const submit = async (text: string, toMain = false) => {
    const run = await runner.start(
      {
        prompt: attachments.prompt(text),
        projectId: ui.draft.projectId,
        attachmentIds: attachments.uploadIds,
        brainContextIds: brain.ids,
        needsMe: ui.draft.needsMe,
        ...agentChoice.start,
      },
      { open: false },
    );
    if (!run) return;
    useQuickRunsStore.getState().add(run.id);
    attachments.clear();
    if (toMain) openInMain(run.id);
  };

  const expand = () => {
    if (!conversationId) {
      void ipc.window.openMain().catch(() => undefined);
      return;
    }
    openInMain(conversationId);
    ui.openNew();
  };

  return {
    collapsed,
    hasDraft: ui.draft.prompt.trim() !== "" || attachments.hasItems || brain.hasItems,
    minimize: () => setCollapsed(true),
    restore: () => setCollapsed(false),
    conversationId,
    closeConversation: () => ui.openNew(),
    expand,
    composer: {
      draft: ui.draft,
      agentChoice,
      options: projectOptions(projects),
      attachments,
      brain,
      busy: runner.busy,
      error: runner.error,
      focusToken: ui.focusToken,
      slashCommands,
      fileMentions,
      onDraft: ui.setDraft,
      onSubmit: (prompt: string) => void submit(prompt),
      onSendToMain: (prompt: string) => void submit(prompt, true),
    },
  };
}
