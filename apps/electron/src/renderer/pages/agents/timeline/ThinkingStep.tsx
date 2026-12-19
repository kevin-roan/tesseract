import { useState } from "react";
import { Icon } from "../../../components/Icon";
import { MarkdownView } from "../../../components/MarkdownView";
import { Spinner } from "../../../components/Spinner";
import { Text } from "../../../components/Text";
import { STEP_GLYPH_SIZE, STEP_SPINNER_SIZE } from "./constants";
import { ACTIVITY_LABELS } from "./labels";
import type { TimelineItem } from "./model";
import styles from "./RunTimeline.module.css";

export interface ThinkingStepProps {
  step: TimelineItem;
  /** The latest step of a live activity: it still reads "Thinking". */
  live?: boolean;
}

/** One "Thought": a single line of the reasoning, click to read it all. */
export function ThinkingStep({ step, live = false }: ThinkingStepProps) {
  const [expanded, setExpanded] = useState(false);
  const preview = step.text.split("\n").find((line) => line.trim()) ?? "";
  return (
    <div className={styles.thought}>
      <button type="button" className={styles.tool} aria-expanded={expanded} aria-label={live ? ACTIVITY_LABELS.thinking : ACTIVITY_LABELS.thought} onClick={() => setExpanded((open) => !open)}>
        <span className={styles.toolGlyph}>{live ? <Spinner size={STEP_SPINNER_SIZE} /> : <Icon name="thinking" size={STEP_GLYPH_SIZE} color="text-secondary" />}</span>
        <Text variant="label" color="text-secondary" className={styles.toolName}>
          {live ? ACTIVITY_LABELS.thinking : ACTIVITY_LABELS.thought}
        </Text>
        {expanded ? null : (
          <span className={styles.toolBody}>
            <Text variant="caption" color="text-tertiary">
              {preview}
            </Text>
          </span>
        )}
      </button>
      {expanded ? (
        <div className={styles.thoughtBody}>
          <MarkdownView text={step.text} variant="bodySmall" color="text-secondary" />
        </div>
      ) : null}
    </div>
  );
}
