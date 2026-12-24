import type { IssuePriority, IssueStatus } from "@tesseract/protocol";
import type { AgentChoice } from "../../../../features/agents/providers";
import type { AssigneeValue } from "../../../../features/issues/types";
import type { SemanticColor } from "../../../../theme/colors";
import type { IconName } from "../../../../theme/icons";

export type IssueScope = "all" | "claude" | "mine";
export type IssueLayout = "board" | "list";
export type AgentIndicator = "running" | "failed" | null;
export type ClaudeHint = "starts" | "waits" | null;

export interface StatusAppearance {
  icon: IconName;
  color: SemanticColor;
}

export interface IssueDraft {
  title: string;
  description: string;
  status: IssueStatus | null;
  priority: IssuePriority;
  assignee: AssigneeValue;
  labels: string[];
  projectId: string | null;
  /** What runs it once assigned to the agent; null uses the default provider. */
  choice: AgentChoice | null;
}

export interface IssueColumn<T> {
  status: IssueStatus;
  issues: T[];
}

export interface DropPosition {
  status: IssueStatus;
  beforeId: string | null;
}
