import { Icon } from "../../../components/Icon";
import { IconButton } from "../../../components/IconButton";
import { Text } from "../../../components/Text";
import { CONVERSATION_LABELS as L } from "../../../features/agents/labels";
import type { QueuedMessage } from "../../../features/agents/queue-store";
import styles from "./Conversation.module.css";

export interface QueuedMessagesProps {
  messages: readonly QueuedMessage[];
  onRemove(id: string): void;
}

/** Replies written while Claude works; they go out together as soon as the run ends. */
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
          <Text variant="body" wrap lines={2} className={styles.queuedText} title={message.prompt}>
            {message.prompt}
          </Text>
          <IconButton icon="close" label={L.queuedRemove} size={22} onClick={() => onRemove(message.id)} />
        </div>
      ))}
    </section>
  );
}
