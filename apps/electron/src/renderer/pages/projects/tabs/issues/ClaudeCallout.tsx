import { AgentBadge } from "../../../../components/AgentBadge";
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
  const name = state.provider?.name ?? L.agent;
  return (
    <div className={styles.callout} data-active={assigned || undefined}>
      <AgentBadge agent={state.provider?.agent} />
      <div className={styles.calloutText}>
        <Text variant="label">{L.assignTo(name)}</Text>
        <Text variant="caption" color="text-secondary" wrap lines={null}>
          {hint ? L.claudeHints[hint](name) : L.claudeOff(name)}
        </Text>
        {assigned ? (
          <div className={styles.calloutPickers}>
            <ChoicePickers state={state} />
          </div>
        ) : null}
      </div>
      <Switch checked={assigned} label={L.assignTo(name)} onChange={onChange} />
    </div>
  );
}
