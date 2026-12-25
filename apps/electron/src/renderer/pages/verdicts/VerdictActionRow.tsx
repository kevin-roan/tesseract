import type { AgentRunChoice, VerdictAction, VerdictActionResult } from "@tesseract/protocol";
import { ActionButton } from "../../components/ActionButton";
import { Icon } from "../../components/Icon";
import { Text } from "../../components/Text";
import { useChoiceName } from "../../features/agents/hooks/use-choice-name";
import { ACTION_STATE_TONES, PRESET_ICONS } from "../../features/verdicts/constants";
import { ACTION_STATE_LABELS, VERDICTS_LABELS } from "../../features/verdicts/labels";
import { actionPreset, actionSummary } from "../../features/verdicts/model";
import { StatusIndicator } from "./StatusIndicator";
import { VerdictAgentPickers } from "./VerdictAgentPickers";
import styles from "./VerdictsPage.module.css";

export interface VerdictActionRowProps {
  index: number;
  action: VerdictAction;
  result?: VerdictActionResult;
  onOpenRun?(runId: string): void;
  /** Left out once the verdict can't change. */
  onChooseAgent?(choice: AgentRunChoice): void;
}

export function VerdictActionRow({ index, action, result, onOpenRun, onChooseAgent }: VerdictActionRowProps) {
  const state = result?.state ?? "pending";
  const agent = useChoiceName(action.kind === "prompt" ? action : null);
  const runId = action.kind === "prompt" ? result?.refId : null;
  const summary = actionSummary(action, agent);
  return (
    <div className={styles.actionRow} data-state={state}>
      <Text variant="caption" color="text-tertiary" tabular className={styles.actionIndex}>
        {index + 1}
      </Text>
      <span className={styles.actionIcon}>
        <Icon name={PRESET_ICONS[actionPreset(action)]} size={14} />
      </span>
      <span className={styles.rowText}>
        <Text variant="bodySmall" color={state === "skipped" ? "text-tertiary" : "text"} className={styles.rowTitle} title={summary}>
          {summary}
        </Text>
        {action.kind === "prompt" && onChooseAgent ? (
          <span className={styles.actionPickers}>
            <VerdictAgentPickers value={action} onChange={onChooseAgent} />
          </span>
        ) : null}
        {result?.detail ? (
          <Text variant="code" color={state === "failed" ? "danger" : "text-tertiary"} lines={state === "failed" ? null : 3} wrap selectable className={styles.actionDetail}>
            {result.detail}
          </Text>
        ) : null}
      </span>
      {runId && onOpenRun ? <ActionButton size="sm" variant="link" label={VERDICTS_LABELS.openRun} onClick={() => onOpenRun(runId)} /> : null}
      <span className={styles.actionState}>
        <StatusIndicator tone={ACTION_STATE_TONES[state]} busy={state === "running"} />
        <Text variant="caption" color="text-tertiary">
          {ACTION_STATE_LABELS[state]}
        </Text>
      </span>
    </div>
  );
}
