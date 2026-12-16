import type { Upload } from "@tesseract/protocol";
import { MarkdownView } from "../../../components/MarkdownView";
import { Text } from "../../../components/Text";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { formatClock } from "./run-info";
import { UploadChips } from "./UploadChips";
import styles from "./RunTimeline.module.css";

export interface PromptCardProps {
  text: string;
  startedAt: string | null;
  attachments: readonly Upload[];
  author?: string;
}

/** The message that started a turn, with its attachments. */
export function PromptCard({ text, startedAt, attachments, author = CONVERSATION_LABELS.you }: PromptCardProps) {
  return (
    <div className={styles.prompt}>
      <div className={styles.promptHeader}>
        <Text variant="label" color="text-secondary" className={styles.grow}>
          {author}
        </Text>
        <Text variant="caption" color="text-tertiary" tabular>
          {formatClock(startedAt)}
        </Text>
      </div>
      {attachments.length > 0 ? (
        <div className={styles.attachments}>
          <UploadChips uploads={attachments} />
        </div>
      ) : null}
      <MarkdownView text={text} copyLabel={CONVERSATION_LABELS.copyCode} copiedLabel={CONVERSATION_LABELS.codeCopied} />
    </div>
  );
}
