import type { IssueCommentAuthor, IssuePriority, IssueStatus } from "@tesseract/protocol";
import type { IssueLayout, IssueScope } from "./types";

export const ISSUES_LABELS = {
  title: "Issues",
  newIssue: "New issue",
  newIssueIn: (status: string) => `New issue in ${status}`,
  loading: "Loading issues",
  loadFailed: "Couldn't load issues",
  tryAgain: "Try again",
  selection: "Selected issues",
  selectedCount: (count: number) => `${count} selected`,
  clearSelection: "Clear",
  archiveSelected: "Archive",
  deleteSelected: "Delete",
  deleteSelectedHeading: (count: number) => `Delete ${count} ${count === 1 ? "issue" : "issues"}?`,
  deleteBody: "The issues and their activity are removed. Running agent runs are cancelled.",
  deleteConfirm: "Delete",
  cancel: "Cancel",
  emptyTitle: "No issues yet",
  emptyMessage: "Track work for this project here. Assign an issue to the agent and it starts on its own.",
  noMatches: "No issues match this filter.",
  emptyColumn: "No issues",
  board: "Issue board",
  list: "Issues by status",
  layout: "Layout",
  scope: "Show",
  toolbar: "Issue options",
} as const;

export const STATUS_LABELS: Record<IssueStatus, string> = {
  backlog: "Backlog",
  todo: "Todo",
  in_progress: "In Progress",
  in_review: "In Review",
  done: "Done",
  canceled: "Canceled",
};

export const PRIORITY_LABELS: Record<IssuePriority, string> = {
  none: "No priority",
  urgent: "Urgent",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export { ASSIGNEE_FIELD_LABELS as ASSIGNEE_LABELS } from "../../../../features/issues/labels";

export const AUTHOR_LABELS: Record<IssueCommentAuthor, string> = {
  me: "You",
  claude: "Agent",
  system: "Tesseract",
};

export const SCOPE_LABELS: Record<IssueScope, string> = { all: "All", claude: "Agent", mine: "Mine" };
export const LAYOUT_LABELS: Record<IssueLayout, string> = { board: "Board", list: "List" };

export const AGENT_LABELS = {
  running: "The agent is working",
  failed: "The agent's last run failed",
} as const;

export const CREATE_LABELS = {
  title: "New issue",
  titlePlaceholder: "Issue title",
  titleField: "Title",
  descriptionPlaceholder: "Add a description… Markdown works.",
  descriptionField: "Description",
  create: "Create issue",
  cancel: "Cancel",
  status: "Status",
  priority: "Priority",
  assignee: "Assignee",
  labels: "Labels",
  agent: "Agent",
  assignTo: (name: string) => `Assign to ${name}`,
  claudeHints: {
    starts: (name: string) => `${name} starts working as soon as the issue is created.`,
    waits: (name: string) => `${name} starts when the issue leaves Backlog.`,
  },
  claudeOff: (name: string) => `${name} starts on its own once an issue is assigned to it and is not in Backlog.`,
  created: (identifier: string) => `Created ${identifier}`,
} as const;

export const LABEL_EDITOR_LABELS = {
  add: "Add label",
  remove: (label: string) => `Remove ${label}`,
  field: "Labels",
} as const;

export const SHEET_LABELS = {
  close: "Close",
  titleField: "Issue title",
  description: "Description",
  descriptionField: "Issue description",
  descriptionPlaceholder: "Add a description… Markdown works.",
  noDescription: "No description. Click Edit to add one.",
  edit: "Edit",
  save: "Save",
  cancel: "Cancel",
  properties: "Properties",
  project: "Project",
  status: "Status",
  priority: "Priority",
  assignee: "Assignee",
  labels: "Labels",
  claude: "Agent",
  runAgent: (name: string) => `Run ${name} now`,
  running: (name: string) => `${name} is working on this issue.`,
  failed: (name: string) => `${name}'s last run failed.`,
  idle: (name: string) => `Start a ${name} run on this issue now.`,
  closed: (name: string) => `Reopen the issue to run ${name} on it.`,
  viewRun: "View run",
  delete: "Delete issue",
  deleteHeading: (identifier: string) => `Delete ${identifier}?`,
  deleteBody: "The issue and its activity are removed. A running agent run is cancelled.",
  deleteConfirm: "Delete",
  activity: "Activity",
  noActivity: "No activity yet.",
  comment: "Comment",
  commentPlaceholder: "Leave a comment…",
  followUpPlaceholder: "Comment… the agent gets it as a follow-up and continues the work.",
  loading: "Loading issue",
} as const;
