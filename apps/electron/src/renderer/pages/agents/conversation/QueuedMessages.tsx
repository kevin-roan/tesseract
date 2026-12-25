import { AttachmentChip, AttachmentTray } from "../../../components/Composer";
import { Icon } from "../../../components/Icon";
import { IconButton } from "../../../components/IconButton";
import { Text } from "../../../components/Text";
import { formatBytes } from "../../../features/agents/format";
import { CONVERSATION_LABELS as L } from "../../../features/agents/labels";
import type { QueuedMessage } from "../../../features/agents/queue-store";
import { BrainChips } from "../shared/BrainChips";
import styles from "./Conversation.module.css";

export interface QueuedMessagesProps {
  messages: readonly QueuedMessage[];
  onRemove(id: string): void;
}

/** Replies written while Claude works; they go out one at a time, each once the run before it ends. */
export function QueuedMessages({ messages, onRemove }: QueuedMessagesProps) {
  if (messages.length === 0) return null;
  return (
    <section className={styles.queued} aria-label={L.queuedTitle}>
      <div className={styles.queuedHeading}>
        <Icon name="uptime" size={14} color="text-tertiary" />
        <Text variant="caption" color="text-tertiary">
          {L.queuedSummary(messages.length)}
        </Text>
      </div>
      {messages.map((message) => (
        <div key={message.id} className={styles.queuedRow}>
          <div className={styles.queuedBody}>
            {message.attachments.length > 0 ? (
              <AttachmentTray>
                {message.attachments.map((file) => (
                  <AttachmentChip key={file.key} name={file.name} kind={file.kind} meta={formatBytes(file.size)} thumbnailUrl={file.previewUrl} />
                ))}
              </AttachmentTray>
            ) : null}
            <BrainChips contexts={message.brainContexts} />
            <Text variant="body" wrap lines={2} className={styles.queuedText} title={message.prompt}>
              {message.prompt}
            </Text>
          </div>
          <IconButton icon="close" label={L.queuedRemove} size={22} onClick={() => onRemove(message.id)} />
        </div>
      ))}
    </section>
  );
}
