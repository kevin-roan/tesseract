import type { AgentRunChoice, DispatchIssue, Issue } from "@tesseract/protocol";
import { useCallback, useState } from "react";
import { ActionButton } from "../../../../components/ActionButton";
import { AgentBadge } from "../../../../components/AgentBadge";
import { Text } from "../../../../components/Text";
import { useAgentChoice } from "../../../../features/agents/hooks/use-agent-choice";
import { useRunProviderName } from "../../../../features/agents/hooks/use-run-provider-name";
import { savedChoice, startChoice, type AgentChoice } from "../../../../features/agents/providers";
import { ChoicePickers } from "../../../agents/shared/ChoicePickers";
import { AgentIndicator } from "./IssueGlyphs";
import { SHEET_LABELS as L } from "./labels";
import { agentIndicator, canDispatch, isClosed } from "./model";
import styles from "./IssueSheet.module.css";

export interface ClaudeRunPanelProps {
  issue: Issue;
  /** Keeps the choice for the issue's next run. */
  onChoose(choice: AgentRunChoice): void;
  onDispatch(choice: DispatchIssue): void;
  onViewRun(runId: string): void;
}

function statusText(issue: Issue, worker: string, next: string): string {
  const indicator = agentIndicator(issue);
  if (indicator === "running") return L.running(worker);
  if (isClosed(issue.status)) return L.closed(next);
  return indicator === "failed" ? L.failed(worker) : L.idle(next);
}

export function ClaudeRunPanel({ issue, onChoose, onDispatch, onViewRun }: ClaudeRunPanelProps) {
  const runId = issue.agentRunId;
  const [picked, setPicked] = useState<AgentChoice | null>(null);
  const pick = useCallback(
    (choice: AgentChoice) => {
      setPicked(choice);
      onChoose(startChoice(choice));
    },
    [onChoose],
  );
  const agentChoice = useAgentChoice(picked ?? savedChoice(issue.runWith), pick);
  const worker = useRunProviderName(runId) ?? L.claude;
  const next = agentChoice.provider?.name ?? L.claude;
  return (
    <section className={styles.claude} aria-label={next}>
      <AgentBadge agent={agentChoice.provider?.agent} />
      <div className={styles.claudeText}>
        <span className={styles.claudeTitle}>
          <Text variant="label">{next}</Text>
          <AgentIndicator issue={issue} />
        </span>
        <Text variant="caption" color="text-secondary" wrap lines={null}>
          {statusText(issue, worker, next)}
        </Text>
      </div>
      {runId ? <ActionButton size="sm" variant="flat" icon="external" label={L.viewRun} onClick={() => onViewRun(runId)} /> : null}
      <ChoicePickers state={agentChoice} />
      <ActionButton
        size="sm"
        variant="primary"
        icon="play"
        label={L.runAgent(next)}
        disabled={!canDispatch(issue) || agentChoice.locked !== null}
        onClick={() => onDispatch(agentChoice.start)}
      />
    </section>
  );
}
