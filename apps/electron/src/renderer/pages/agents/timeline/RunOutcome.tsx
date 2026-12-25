import type { AgentRun } from "@tesseract/protocol";
import { MarkdownView } from "../../../components/MarkdownView";
import { Notice } from "../../../components/Notice";
import { Text } from "../../../components/Text";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { BRIEF_LABELS } from "./labels";
import type { TimelineItem } from "./model";
import { ReplyActions } from "./ReplyActions";
import { runBrief } from "./run-info";
import styles from "./RunTimeline.module.css";

export interface RunOutcomeProps {
  item: TimelineItem;
  run: AgentRun;
  now?: number;
  /** Forks the chat after a turn; left out where that is not possible. */
  onFork?: (run: AgentRun) => void;
  /** Retries a failed run. */
  onRetry?: () => void;
  retrying?: boolean;
}

/** Below the last event: a result Claude did not already say, the error, the one-line brief and what can be done with the reply. */
export function RunOutcome({ item, run, now, onFork, onRetry, retrying = false }: RunOutcomeProps) {
  return (
    <div className={styles.outcome}>
      {item.text ? <MarkdownView text={item.text} copyLabel={CONVERSATION_LABELS.copyCode} copiedLabel={CONVERSATION_LABELS.codeCopied} /> : null}
      {item.state === "failed" && item.error ? (
        <Notice
          variant="filled"
          tone="danger"
          title={BRIEF_LABELS.error}
          message={item.error}
          actionLabel={onRetry ? CONVERSATION_LABELS.retryRun : undefined}
          onAction={onRetry && !retrying ? onRetry : undefined}
        />
      ) : null}
      <div className={styles.footer}>
        <Text variant="caption" color="text-tertiary" tabular wrap lines={null}>
          {runBrief(run, now)}
        </Text>
        <ReplyActions id={run.id} text={item.result} onFork={onFork && (() => onFork(run))} />
      </div>
    </div>
  );
}
