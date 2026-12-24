import { useMemo } from "react";
import { usePageHeader } from "../../shell";
import { useAgentEvents } from "../../features/agents/hooks/use-agent-events";
import { useAgentAttachments } from "../../features/agents/hooks/use-attachments";
import { useDraftChoice } from "../../features/agents/hooks/use-draft-choice";
import { useAgentsParams } from "../../features/agents/hooks/use-agents-params";
import { useConversationList } from "../../features/agents/hooks/use-conversation-list";
import { useSplitLayout } from "../../features/agents/hooks/use-split-layout";
import { useStartRun, type StartRunInput } from "../../features/agents/hooks/use-start-run";
import { useFileMentions } from "../../features/agents/hooks/use-file-mentions";
import { useSlashCommands } from "../../features/agents/hooks/use-slash-commands";
import { useStartInChatWindow } from "../../features/agents/hooks/use-chat-window";
import { newWindowPrompt, withAppCommands } from "../../features/agents/slash-commands";
import { projectOptions } from "../../features/agents/model";
import { useAgentsUi } from "../../features/agents/store";
import { DeleteConfirmHost } from "./DeleteConfirmHost";
import { DetailStack } from "./detail/DetailStack";
import { NewConversationView } from "./detail/NewConversationView";
import { HeaderActions } from "./HeaderActions";
import styles from "./AgentsPage.module.css";

export default function AgentsPage() {
  const ui = useAgentsUi();
  const layout = useSplitLayout();
  const model = useConversationList();
  const runner = useStartRun();
  const attachments = useAgentAttachments();

  useAgentEvents();
  const agentChoice = useDraftChoice();
  useAgentsParams((input: StartRunInput) => (agentChoice.locked ? null : runner.start({ ...input, ...agentChoice.start })), runner.ready && !agentChoice.loading);
  usePageHeader({ actions: useMemo(() => <HeaderActions />, []) });

  const fileMentions = useFileMentions(ui.draft.projectId);
  const claudeCommands = useSlashCommands(ui.draft.projectId, agentChoice.choice?.agent ?? null);
  const slashCommands = useMemo(() => withAppCommands(claudeCommands), [claudeCommands]);
  const startInWindow = useStartInChatWindow();

  const submit = async (text: string) => {
    const windowPrompt = newWindowPrompt(text);
    if (windowPrompt !== null) {
      const started = await startInWindow({
        prompt: attachments.prompt(windowPrompt),
        projectId: ui.draft.projectId,
        attachmentIds: attachments.uploadIds,
        ...agentChoice.start,
      });
      if (started) {
        ui.setDraft({ prompt: "" });
        attachments.clear();
      }
      return;
    }
    const run = await runner.start({
      prompt: attachments.prompt(text),
      projectId: ui.draft.projectId,
      attachmentIds: attachments.uploadIds,
      ...agentChoice.start,
    });
    if (run) attachments.clear();
  };

  const newView = (
    <NewConversationView
      draft={ui.draft}
      agentChoice={agentChoice}
      options={projectOptions(model.projects)}
      attachments={attachments}
      busy={runner.busy}
      error={runner.error}
      focusToken={ui.focusToken}
      slashCommands={slashCommands}
      fileMentions={fileMentions}
      onDraft={ui.setDraft}
      onSubmit={(prompt) => void submit(prompt)}
      onClose={ui.closeDetail}
    />
  );

  return (
    <div ref={layout.ref} className={styles.page}>
      <div className={styles.detail}>
        <DetailStack view={ui.view} runId={ui.selectedRunId} compact={layout.compact} newView={newView} onClose={ui.closeDetail} />
      </div>
      <DeleteConfirmHost />
    </div>
  );
}
