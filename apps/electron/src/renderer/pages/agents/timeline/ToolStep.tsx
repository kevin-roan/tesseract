import { useState } from "react";
import { Icon } from "../../../components/Icon";
import { Spinner } from "../../../components/Spinner";
import { Text } from "../../../components/Text";
import { joinMeta } from "../../../features/agents/format";
import { STEP_GLYPH_SIZE, STEP_SPINNER_SIZE } from "./constants";
import type { TimelineItem } from "./model";
import styles from "./RunTimeline.module.css";

export interface ToolStepProps {
  step: TimelineItem;
}

function StepGlyph({ status }: { status: TimelineItem["status"] }) {
  if (status === "pending") return <Spinner size={STEP_SPINNER_SIZE} />;
  if (status === "error") return <Icon name="failed" size={STEP_GLYPH_SIZE} color="danger" />;
  if (status === "ok") return <Icon name="success" size={STEP_GLYPH_SIZE} color="success" />;
  return <Icon name="tool" size={STEP_GLYPH_SIZE} color="text-secondary" />;
}

/** One tool call on a single line; click to read all of it and its result. */
export function ToolStep({ step }: ToolStepProps) {
  const [expanded, setExpanded] = useState(false);
  const summary = step.text || step.result || "";
  const result = step.text && step.result ? step.result : null;
  return (
    <button
      type="button"
      className={styles.tool}
      aria-expanded={expanded}
      aria-label={joinMeta(step.tool, summary.split("\n")[0])}
      onClick={() => setExpanded((open) => !open)}
    >
      <span className={styles.toolGlyph}>
        <StepGlyph status={step.status} />
      </span>
      {step.tool ? (
        <Text variant="label" color="text-secondary" className={styles.toolName}>
          {step.tool}
        </Text>
      ) : null}
      <span className={styles.toolBody}>
        <Text variant="code" color="text-tertiary" wrap={expanded} lines={null} selectable={expanded} className={expanded ? styles.preWrap : undefined}>
          {expanded ? summary : summary.split("\n")[0]}
        </Text>
        {expanded && result ? (
          <Text variant="code" color={step.status === "error" ? "danger" : "text-secondary"} wrap lines={null} selectable className={styles.toolResult}>
            {result}
          </Text>
        ) : null}
      </span>
    </button>
  );
}
