import { EmptyState } from "../../../components/EmptyState";
import { IconButton } from "../../../components/IconButton";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { SpeechBar } from "../../../features/speech";
import { RunTimeline } from "../timeline";
import { ConversationTitle } from "./ConversationTitle";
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
  const { run, fork, runs, events, error, reload, now, title, project } = useConversationPreview(runId);
  const spokenIds = useReplyIds(run, runs);
  return (
    <section className={styles.conversation} aria-label={title || undefined}>
      <header className={styles.header}>
        <div className={styles.headerStart}>
          {run ? <RunStateGlyph state={run.state} /> : null}
          <ConversationTitle project={project} title={title} fork={fork} />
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
