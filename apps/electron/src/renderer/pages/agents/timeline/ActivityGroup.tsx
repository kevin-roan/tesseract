import { memo, useState } from "react";
import { Icon } from "../../../components/Icon";
import { Text } from "../../../components/Text";
import { STEP_GLYPH_SIZE } from "./constants";
import { ACTIVITY_LABELS } from "./labels";
import type { TimelineItem } from "./model";
import { activitySummary } from "./run-info";
import { ToolStep } from "./ToolStep";
import styles from "./RunTimeline.module.css";

export interface ActivityGroupProps {
  activity: TimelineItem;
  now?: number;
}

function Step({ step }: { step: TimelineItem }) {
  if (step.kind === "tool") return <ToolStep step={step} />;
  return (
    <Text variant="caption" color="text-tertiary" wrap lines={null} selectable className={styles.systemStep}>
      {step.text}
    </Text>
  );
}

/** Claude's tool calls between two replies: "Working 00:04" while live, "Worked for 6m" once done; click to unfold. */
function ActivityGroupView({ activity, now }: ActivityGroupProps) {
  const [expanded, setExpanded] = useState(false);
  const summary = activitySummary(activity, now);
  const foldable = activity.steps.length > 0;
  return (
    <div className={styles.activity} data-active={summary.active || undefined}>
      <button
        type="button"
        className={styles.activitySummary}
        aria-expanded={foldable ? expanded : undefined}
        aria-label={foldable ? (expanded ? ACTIVITY_LABELS.hide : ACTIVITY_LABELS.show) : undefined}
        disabled={!foldable}
        onClick={() => setExpanded((open) => !open)}
      >
        <Text variant="bodySmall" color="text-tertiary">
          {summary.title}
        </Text>
        {summary.value ? (
          <Text variant="bodySmall" color={summary.active ? "text" : "text-tertiary"} tabular>
            {summary.value}
          </Text>
        ) : null}
        {foldable ? (
          <span className={styles.activityCaret} data-open={expanded || undefined}>
            <Icon name="caret-right" size={STEP_GLYPH_SIZE} color="text-tertiary" />
          </span>
        ) : null}
      </button>
      {summary.line && !expanded ? (
        <div className={styles.rail}>
          <Text variant="bodySmall" color="text-secondary" wrap lines={2}>
            {summary.line}
          </Text>
        </div>
      ) : null}
      {expanded ? (
        <div className={styles.rail}>
          {activity.steps.map((step) => (
            <Step key={step.key} step={step} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export const ActivityGroup = memo(ActivityGroupView);
