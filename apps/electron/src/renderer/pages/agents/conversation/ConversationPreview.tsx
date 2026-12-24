import { EmptyState } from "../../../components/EmptyState";
import { Icon } from "../../../components/Icon";
import { IconButton } from "../../../components/IconButton";
import { Text } from "../../../components/Text";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { SpeechBar } from "../../../features/speech";
import { RunTimeline } from "../timeline";
import { RunStateGlyph } from "./RunStateGlyph";
import { useConversationPreview } from "./use-conversation-preview";
import { useReplyIds } from "./use-reply-ids";
import styles from "./Conversation.module.css";

export interface ConversationPreviewProps {
  runId: string;
  onOpen(runId: string): void;
}

/** A conversation to read: the live timeline without the composer or actions. */
export function ConversationPreview({ runId, onOpen }: ConversationPreviewProps) {
  const { run, runs, events, error, reload, now, title, project } = useConversationPreview(runId);
  const spokenIds = useReplyIds(run, runs);
  return (
    <section className={styles.conversation} aria-label={title || undefined}>
      <header className={styles.header}>
        <div className={styles.headerStart}>
          {run ? <RunStateGlyph state={run.state} /> : null}
          <Text variant="label" color="text-secondary" className={styles.headerProject} redact>
            {project}
          </Text>
          {run ? <Icon name="caret-right" color="text-tertiary" className={styles.headerCaret} /> : null}
          <Text variant="label" className={styles.headerTitle}>
            {title}
          </Text>
        </div>
        <IconButton icon="fullscreen" label={CONVERSATION_LABELS.openInMain} onClick={() => onOpen(runId)} />
      </header>
      <div className={styles.content}>
        {run ? (
          <RunTimeline run={run} events={events} runs={runs} now={now} />
        ) : error ? (
          <EmptyState title={CONVERSATION_LABELS.loadFailedTitle} message={error} icon="warning" actionLabel={CONVERSATION_LABELS.retry} onAction={reload} />
        ) : (
          <EmptyState title={CONVERSATION_LABELS.loading} loading />
        )}
        <SpeechBar ids={spokenIds} />
      </div>
    </section>
  );
}
