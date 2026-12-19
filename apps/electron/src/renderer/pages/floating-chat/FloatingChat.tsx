import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router";
import { GlobalLayer } from "../../app/feedback";
import { useIncognitoRoot } from "../../app/incognito";
import { ActionButton } from "../../components/ActionButton";
import { ConversationPane } from "../agents/conversation";
import { IconButton } from "../../components/IconButton";
import { Text } from "../../components/Text";
import { Titlebar } from "../../components/Titlebar";
import { ToastHost } from "../../components/Toast";
import { useAgentEvents } from "../../features/agents/hooks/use-agent-events";
import { useAgentAttachments } from "../../features/agents/hooks/use-attachments";
import { useConversationList } from "../../features/agents/hooks/use-conversation-list";
import { useSlashCommands } from "../../features/agents/hooks/use-slash-commands";
import { useStartRun } from "../../features/agents/hooks/use-start-run";
import { projectOptions, runAgentModel } from "../../features/agents/model";
import { withAppCommands } from "../../features/agents/slash-commands";
import { useAgentsUi } from "../../features/agents/store";
import { useVoiceHost } from "../../features/voice";
import { ipc } from "../../lib/ipc";
import { DeleteConfirmHost } from "../agents/DeleteConfirmHost";
import { FloatingNew } from "./FloatingNew";
import { FLOATING_CHAT_LABELS } from "./labels";
import styles from "./FloatingChat.module.css";

/** The Agents chat in a small always-on-top window: the one-composer new conversation and the conversation, minimizable to its titlebar. */
export default function FloatingChat() {
  const { runId } = useParams();
  const [collapsed, setCollapsed] = useState(false);
  const ui = useAgentsUi();
  const model = useConversationList();
  const runner = useStartRun();
  const attachments = useAgentAttachments();
  useAgentEvents();
  useIncognitoRoot();
  useVoiceHost();

  useEffect(() => {
    const state = useAgentsUi.getState();
    if (runId) state.select(runId);
    else if (state.view !== "conversation") state.openNew();
  }, [runId]);

  const claudeCommands = useSlashCommands(ui.draft.projectId);
  const slashCommands = useMemo(
    () => withAppCommands(claudeCommands),
    [claudeCommands],
  );

  const submit = async (text: string) => {
    const run = await runner.start({
      prompt: attachments.prompt(text),
      projectId: ui.draft.projectId,
      attachmentIds: attachments.uploadIds,
      agent: ui.draft.agent,
      model: runAgentModel(ui.draft.agent, ui.draft.model),
    });
    if (run) attachments.clear();
  };

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    void ipc.window.collapseFloating(next);
  };

  const conversation = ui.view === "conversation" && ui.selectedRunId;

  const moveToMain = () => {
    const id = ui.selectedRunId;
    if (!id) return;
    void ipc.window.openInMain(id);
    ui.openNew();
  };

  const newView = (
    <FloatingNew
      draft={ui.draft}
      options={projectOptions(model.projects)}
      attachments={attachments}
      busy={runner.busy}
      error={runner.error}
      focusToken={ui.focusToken}
      slashCommands={slashCommands}
      onDraft={ui.setDraft}
      onSubmit={(prompt) => void submit(prompt)}
    />
  );

  return (
    <div className={styles.window}>
      <Titlebar
        start={
          <Text variant="label" color="text-secondary" className={styles.title}>
            {FLOATING_CHAT_LABELS.title}
          </Text>
        }
        end={
          <>
            {conversation ? (
              <ActionButton
                variant="link"
                icon="external"
                label={FLOATING_CHAT_LABELS.moveToMain}
                onClick={moveToMain}
              />
            ) : null}
            <IconButton
              icon={collapsed ? "caret-right" : "caret-down"}
              label={
                collapsed
                  ? FLOATING_CHAT_LABELS.expand
                  : FLOATING_CHAT_LABELS.collapse
              }
              onClick={toggle}
            />
          </>
        }
        divider={!collapsed}
      />
      {collapsed ? null : (
        <main className={styles.body}>
          {conversation ? (
            <ConversationPane
              runId={ui.selectedRunId!}
              compact
              onClose={ui.openNew}
            />
          ) : (
            newView
          )}
        </main>
      )}
      <DeleteConfirmHost />
      <GlobalLayer />
      <ToastHost />
    </div>
  );
}
