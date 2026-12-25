import type { ClaudeSession } from "@tesseract/protocol";
import { useMemo } from "react";
import { useBackToOrigin } from "../../../app/navigation";
import { EmptyState } from "../../../components/EmptyState";
import { Timeline } from "../../../components/Timeline";
import { useFileMentions } from "../../../features/agents/hooks/use-file-mentions";
import { useSlashCommands } from "../../../features/agents/hooks/use-slash-commands";
import { CONVERSATION_LABELS, SESSION_LABELS } from "../../../features/agents/labels";
import { withAppCommands } from "../../../features/agents/slash-commands";
import { SpeechBar } from "../../../features/speech";
import { cx } from "../../../lib/cx";
import { AccountCarryDialog } from "../conversation/AccountCarryDialog";
import { ConversationHeader } from "../conversation/ConversationHeader";
import { FollowUpComposer } from "../conversation/FollowUpComposer";
import { headerActions } from "../conversation/model";
import { useSpokenIds } from "../conversation/use-reply-ids";
import { SessionHistory } from "../timeline/SessionHistory";
import { useSessionChat } from "./use-session-chat";
import styles from "../conversation/Conversation.module.css";

const NO_RUN_IDS: readonly string[] = [];

export interface SessionPaneProps {
  session: ClaudeSession;
  compact: boolean;
}

/** A chat started outside Tesseract, shown like any other and continued by replying. */
export function SessionPane({ session, compact }: SessionPaneProps) {
  const chat = useSessionChat(session);
  const { history, composer } = chat;
  const back = useBackToOrigin();
  const spokenIds = useSpokenIds(NO_RUN_IDS, history.messages);
  const fileMentions = useFileMentions(session.projectId);
  const claudeCommands = useSlashCommands(session.projectId, composer.provider.agent);
  const slashCommands = useMemo(() => withAppCommands(claudeCommands, true), [claudeCommands]);
  return (
    <section className={styles.conversation} data-compact={compact || undefined} aria-label={chat.title}>
      <ConversationHeader
        run={null}
        title={chat.title}
        project={chat.project}
        actions={headerActions(null, [])}
        sections={[[{ id: "copy-session", label: CONVERSATION_LABELS.copySession, onSelect: chat.copySession }]]}
        stopping={false}
        onStop={() => undefined}
        onOpenTerminal={() => undefined}
        onManage={() => undefined}
        onBack={back ?? undefined}
      />
      <div className={styles.content}>
        <div className={cx(styles.body, styles.bodyLayer)}>
          {history.loading ? (
            <EmptyState loading title={CONVERSATION_LABELS.loading} />
          ) : history.error ? (
            <EmptyState
              icon="warning"
              title={CONVERSATION_LABELS.loadFailedTitle}
              message={history.error}
              actionLabel={CONVERSATION_LABELS.retry}
              onAction={() => void history.reload()}
            />
          ) : history.messages.length === 0 ? (
            <EmptyState title={SESSION_LABELS.empty} />
          ) : (
            <Timeline resetKey={session.sessionId} jumpLabel={CONVERSATION_LABELS.jump} header={<SessionHistory sessionId={session.sessionId} messages={history.messages} truncated={history.truncated} />} />
          )}
        </div>
        <SpeechBar ids={spokenIds} />
        <FollowUpComposer {...composer} notices={chat.notices} autoFocus slashCommands={slashCommands} fileMentions={fileMentions} />
        <AccountCarryDialog carry={chat.carry} />
      </div>
    </section>
  );
}
