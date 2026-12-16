import type { IssueAssignee } from "@tesseract/protocol";

export type AssigneeFilter = "all" | "claude" | "me" | "people";

export interface AssigneeValue {
  assignee: IssueAssignee | null;
  name: string | null;
}

export interface ProjectRef {
  id: string;
  name: string;
}
