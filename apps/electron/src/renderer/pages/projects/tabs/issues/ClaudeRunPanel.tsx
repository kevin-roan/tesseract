import { DEFAULT_AGENT_KIND, type AgentKind, type DispatchIssue, type Issue } from "@tesseract/protocol";
import { useState } from "react";
import { ActionButton } from "../../../../components/ActionButton";
import { ClaudeMark } from "../../../../components/ClaudeMark";
import { Text } from "../../../../components/Text";
import { DEFAULT_MODEL_KEY } from "../../../../features/agents/constants";
import { runAgentModel } from "../../../../features/agents/model";
import { AgentPicker } from "../../../agents/shared/AgentPicker";
import { ModelPicker } from "../../../agents/shared/ModelPicker";
import { AgentIndicator } from "./IssueGlyphs";
import { SHEET_LABELS as L } from "./labels";
import { agentIndicator, canDispatch, isClosed } from "./model";
import styles from "./IssueSheet.module.css";

export interface ClaudeRunPanelProps {
  issue: Issue;
  onDispatch(choice: DispatchIssue): void;
  onViewRun(runId: string): void;
}

function statusText(issue: Issue): string {
  const indicator = agentIndicator(issue);
  if (indicator === "running") return L.runningClaude;
  if (isClosed(issue.status)) return L.closedClaude;
  return indicator === "failed" ? L.failedClaude : L.idleClaude;
}

export function ClaudeRunPanel({ issue, onDispatch, onViewRun }: ClaudeRunPanelProps) {
  const runId = issue.agentRunId;
  const [agent, setAgent] = useState<AgentKind>(DEFAULT_AGENT_KIND);
  const [model, setModel] = useState<string>(DEFAULT_MODEL_KEY);
  const dispatch = () => {
    const chosen = runAgentModel(agent, model);
    onDispatch({ agent, ...(chosen ? { model: chosen } : {}) });
  };
  return (
    <section className={styles.claude} aria-label={L.claude}>
      <ClaudeMark size={22} badge />
      <div className={styles.claudeText}>
        <span className={styles.claudeTitle}>
          <Text variant="label">{L.claude}</Text>
          <AgentIndicator issue={issue} />
        </span>
        <Text variant="caption" color="text-secondary" wrap lines={null}>
          {statusText(issue)}
        </Text>
      </div>
      {runId ? <ActionButton size="sm" variant="flat" icon="external" label={L.viewRun} onClick={() => onViewRun(runId)} /> : null}
      <AgentPicker
        value={agent}
        onChange={(next) => {
          if (next === agent) return;
          setAgent(next);
          setModel(DEFAULT_MODEL_KEY);
        }}
      />
      <ModelPicker agent={agent} value={model} onChange={setModel} />
      <ActionButton size="sm" variant="primary" icon="play" label={L.runClaude} disabled={!canDispatch(issue)} onClick={dispatch} />
    </section>
  );
}
