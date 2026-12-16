import type { VerdictAction, VerdictActionResult } from "@tesseract/protocol";
import { Icon } from "../../components/Icon";
import { Text } from "../../components/Text";
import { ACTION_STATE_TONES, PRESET_ICONS } from "../../features/verdicts/constants";
import { ACTION_STATE_LABELS } from "../../features/verdicts/labels";
import { actionPreset, actionSummary } from "../../features/verdicts/model";
import { StatusIndicator } from "./StatusIndicator";
import styles from "./VerdictsPage.module.css";

export interface VerdictActionRowProps {
  index: number;
  action: VerdictAction;
  result?: VerdictActionResult;
}

export function VerdictActionRow({ index, action, result }: VerdictActionRowProps) {
  const state = result?.state ?? "pending";
  return (
    <div className={styles.actionRow} data-state={state}>
      <Text variant="caption" color="text-tertiary" tabular className={styles.actionIndex}>
        {index + 1}
      </Text>
      <span className={styles.actionIcon}>
        <Icon name={PRESET_ICONS[actionPreset(action)]} size={14} />
      </span>
      <span className={styles.rowText}>
        <Text variant="bodySmall" color={state === "skipped" ? "text-tertiary" : "text"} className={styles.rowTitle} title={actionSummary(action)}>
          {actionSummary(action)}
        </Text>
        {result?.detail ? (
          <Text variant="code" color={state === "failed" ? "danger" : "text-tertiary"} lines={3} wrap selectable className={styles.actionDetail}>
            {result.detail}
          </Text>
        ) : null}
      </span>
      <span className={styles.actionState}>
        <StatusIndicator tone={ACTION_STATE_TONES[state]} busy={state === "running"} />
        <Text variant="caption" color="text-tertiary">
          {ACTION_STATE_LABELS[state]}
        </Text>
      </span>
    </div>
  );
}
