import type { Upload } from "@tesseract/protocol";
import { IconButton } from "../../../components/IconButton";
import { MarkdownView } from "../../../components/MarkdownView";
import { Text } from "../../../components/Text";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import type { BrainPick } from "../../../features/brain/types";
import { BrainChips } from "../shared/BrainChips";
import { OPEN_TURN_BUTTON_SIZE, OPEN_TURN_ICON_SIZE } from "./constants";
import { formatClock } from "./run-info";
import { UploadChips } from "./UploadChips";
import styles from "./RunTimeline.module.css";

export interface PromptCardProps {
  text: string;
  startedAt: string | null;
  attachments: readonly Upload[];
  brainContexts?: readonly BrainPick[];
  author?: string;
  onOpen?: () => void;
}

export function PromptCard({ text, startedAt, attachments, brainContexts, author = CONVERSATION_LABELS.you, onOpen }: PromptCardProps) {
  return (
    <div className={styles.prompt}>
      <div className={styles.promptHeader}>
        <Text variant="label" color="text-secondary" className={styles.grow}>
          {author}
        </Text>
        <Text variant="caption" color="text-tertiary" tabular>
          {formatClock(startedAt)}
        </Text>
        {onOpen ? (
          <IconButton icon="external" size={OPEN_TURN_BUTTON_SIZE} iconSize={OPEN_TURN_ICON_SIZE} label={CONVERSATION_LABELS.openTurn} className={styles.openTurn} onClick={onOpen} />
        ) : null}
      </div>
      {attachments.length > 0 ? (
        <div className={styles.attachments}>
          <UploadChips uploads={attachments} />
        </div>
      ) : null}
      <BrainChips contexts={brainContexts} />
      <MarkdownView text={text} copyLabel={CONVERSATION_LABELS.copyCode} copiedLabel={CONVERSATION_LABELS.codeCopied} />
    </div>
  );
}
