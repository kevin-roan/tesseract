import type { VerdictChat } from "@tesseract/protocol";
import { ForkedFrom, type ForkOrigin } from "../../components/ForkedFrom";
import { Text } from "../../components/Text";
import { CHAT_STATUS_TONES } from "../../features/verdicts/constants";
import { CHAT_STATUS_LABELS, VERDICTS_LABELS } from "../../features/verdicts/labels";
import { StatusIndicator } from "./StatusIndicator";
import styles from "./VerdictsPage.module.css";

export interface VerdictChatRowProps {
  chat: VerdictChat;
  /** Where a forked chat came from. */
  fork?: ForkOrigin | null;
  time?: string;
  onOpen?: (runId: string) => void;
}

export function VerdictChatRow({ chat, fork, time, onOpen }: VerdictChatRowProps) {
  const status = CHAT_STATUS_LABELS[chat.status];
  return (
    <button
      type="button"
      className={styles.row}
      data-status={chat.status}
      title={VERDICTS_LABELS.openChat(chat.title)}
      onClick={onOpen ? () => onOpen(chat.agentRunId) : undefined}
    >
      <StatusIndicator tone={CHAT_STATUS_TONES[chat.status]} busy={chat.status === "running"} label={status} />
      <span className={styles.rowText}>
        <Text variant="bodySmall" color="text" className={styles.rowTitle}>
          {chat.title}
        </Text>
        <ForkedFrom fork={fork} />
        {chat.detail ? (
          <Text variant="caption" color={chat.status === "attention" ? "warning" : "text-tertiary"} lines={chat.status === "failed" ? 12 : 2} wrap>
            {chat.detail}
          </Text>
        ) : null}
      </span>
      <Text variant="caption" color={chat.status === "attention" ? "warning" : "text-tertiary"} className={styles.rowMeta}>
        {time ? `${status} · ${time}` : status}
      </Text>
    </button>
  );
}
