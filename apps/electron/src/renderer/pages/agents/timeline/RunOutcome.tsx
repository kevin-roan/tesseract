import type { AgentRun } from "@tesseract/protocol";
import { MarkdownView } from "../../../components/MarkdownView";
import { Notice } from "../../../components/Notice";
import { Text } from "../../../components/Text";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { BRIEF_LABELS } from "./labels";
import type { TimelineItem } from "./model";
import { ReplyCopy } from "./ReplyCopy";
import { runBrief } from "./run-info";
import styles from "./RunTimeline.module.css";

export interface RunOutcomeProps {
  item: TimelineItem;
  run: AgentRun;
  now?: number;
}

/** Below the last event: a result Claude did not already say, the error, the one-line brief and a copy of the reply. */
export function RunOutcome({ item, run, now }: RunOutcomeProps) {
  return (
    <div className={styles.outcome}>
      {item.text ? <MarkdownView text={item.text} copyLabel={CONVERSATION_LABELS.copyCode} copiedLabel={CONVERSATION_LABELS.codeCopied} /> : null}
      {item.state === "failed" && item.error ? <Notice variant="filled" tone="danger" title={BRIEF_LABELS.error} message={item.error} /> : null}
      <div className={styles.footer}>
        <Text variant="caption" color="text-tertiary" tabular wrap lines={null}>
          {runBrief(run, now)}
        </Text>
        <ReplyCopy text={item.result} />
      </div>
    </div>
  );
}
