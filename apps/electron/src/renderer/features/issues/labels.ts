import type { AssigneeFilter } from "./types";

export const ISSUES_PAGE_LABELS = {
  title: "Issues",
  newIssue: "New issue",
  refresh: "Refresh",
  retryFailed: "Retry failed and stopped runs",
  retrying: (count: number) => `Retrying ${count} ${count === 1 ? "issue" : "issues"}`,
  nothingToRetry: "No failed or stopped runs to retry",
  filters: "Issue filters",
  project: "Project",
  assignee: "Assignee",
  allProjects: "All projects",
  emptyTitle: "No issues yet",
  emptyMessage: "Track work across your projects here. Assign an issue to the agent and it starts on its own.",
  noMatches: "No issues match these filters.",
  clearFilters: "Clear filters",
  archiveClosed: "Archive done and canceled issues",
  archivedClosed: (count: number) => `Archived ${count} ${count === 1 ? "issue" : "issues"}. They are kept, just hidden.`,
  nothingToArchive: "No done or canceled issues to archive",
  count: (shown: number, open: number) => `${open} open · ${shown} shown`,
} as const;

export const ASSIGNEE_FILTER_LABELS: Record<AssigneeFilter, string> = { all: "All", claude: "Agent", me: "Me", people: "People" };

export const PROJECT_PICKER_LABELS = {
  field: "Project",
  noProject: "No project",
} as const;

export const ASSIGNEE_FIELD_LABELS = {
  field: "Assignee",
  unassigned: "Unassigned",
  me: "Me",
  claude: "Agent",
  someoneElse: "Someone else…",
  someone: "Someone",
  nameField: "Assignee name",
  namePlaceholder: "Name",
} as const;

export const MEDIA_LABELS = {
  pasted: "pasted-image.png",
  failed: "Could not attach file",
} as const;
