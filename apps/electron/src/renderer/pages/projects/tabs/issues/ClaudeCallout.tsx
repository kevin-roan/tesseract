import { Icon } from "../../../../components/Icon";
import { Switch } from "../../../../components/Switch";
import { Text } from "../../../../components/Text";
import { useAgentChoice } from "../../../../features/agents/hooks/use-agent-choice";
import type { AgentChoice } from "../../../../features/agents/providers";
import { ChoicePickers } from "../../../agents/shared/ChoicePickers";
import { CREATE_LABELS as L } from "./labels";
import type { ClaudeHint } from "./types";
import styles from "./IssueForm.module.css";

export interface ClaudeCalloutProps {
  assigned: boolean;
  hint: ClaudeHint;
  choice: AgentChoice | null;
  onChange(assigned: boolean): void;
  onChoice(choice: AgentChoice): void;
}

export function ClaudeCallout({ assigned, hint, choice, onChange, onChoice }: ClaudeCalloutProps) {
  const state = useAgentChoice(choice, onChoice);
  return (
    <div className={styles.callout} data-active={assigned || undefined}>
      <Icon name="agent" size="lg" color="text-secondary" />
      <div className={styles.calloutText}>
        <Text variant="label">{L.assignAgent}</Text>
        <Text variant="caption" color="text-secondary" wrap lines={null}>
          {hint ? L.claudeHints[hint] : L.claudeOff}
        </Text>
        {assigned ? (
          <div className={styles.calloutPickers}>
            <ChoicePickers state={state} />
          </div>
        ) : null}
      </div>
      <Switch checked={assigned} label={L.assignAgent} onChange={onChange} />
    </div>
  );
}
