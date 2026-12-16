import { ISSUE_PRIORITIES, ISSUE_STATUSES, type Issue, type IssuePriority, type IssueStatus } from "@tesseract/protocol";

import type { OptionMenuItem } from "@/features/sandbox/components/option-menu";
import type { PillTab } from "@/components/ui/pill-tabs";

import {
  ISSUE_ASSIGNEE_ICONS,
  ISSUE_ASSIGNEE_LABELS,
  ISSUE_FILTER_LABELS,
  ISSUE_PRIORITY_ICONS,
  ISSUE_PRIORITY_LABELS,
  ISSUE_STATUS_ICONS,
  ISSUE_STATUS_LABELS,
} from "./content";
import { ISSUE_ASSIGNEE_CHOICES, ISSUE_FILTERS, type IssueAssigneeChoice, type IssueFilterId } from "./issues";

export const STATUS_OPTIONS: OptionMenuItem[] = ISSUE_STATUSES.map((status) => ({
  id: status,
  label: ISSUE_STATUS_LABELS[status],
  icon: ISSUE_STATUS_ICONS[status],
}));

export const PRIORITY_OPTIONS: OptionMenuItem[] = ISSUE_PRIORITIES.map((priority) => ({
  id: priority,
  label: ISSUE_PRIORITY_LABELS[priority],
  icon: ISSUE_PRIORITY_ICONS[priority],
}));

export const ASSIGNEE_OPTIONS: OptionMenuItem[] = ISSUE_ASSIGNEE_CHOICES.map((choice) => ({
  id: choice,
  label: ISSUE_ASSIGNEE_LABELS[choice],
  icon: choice === "claude" ? undefined : ISSUE_ASSIGNEE_ICONS[choice],
}));

/** The assignee options, plus the issue's named person (shown, not pickable) when it is assigned to one. */
export const assigneeOptions = (issue: Pick<Issue, "assignee" | "assigneeName"> | null): OptionMenuItem[] =>
  issue?.assignee === "person"
    ? [...ASSIGNEE_OPTIONS, { id: "person", label: issue.assigneeName ?? ISSUE_ASSIGNEE_LABELS.person, icon: ISSUE_ASSIGNEE_ICONS.person, disabled: true }]
    : ASSIGNEE_OPTIONS;

export const FILTER_SEGMENTS: PillTab<IssueFilterId>[] = ISSUE_FILTERS.map((filter) => ({
  value: filter,
  label: ISSUE_FILTER_LABELS[filter],
}));

export const STATUS_SEGMENTS: PillTab<IssueStatus>[] = ISSUE_STATUSES.map((status) => ({
  value: status,
  label: ISSUE_STATUS_LABELS[status],
}));

export const PRIORITY_SEGMENTS: PillTab<IssuePriority>[] = ISSUE_PRIORITIES.map((priority) => ({
  value: priority,
  label: ISSUE_PRIORITY_LABELS[priority],
}));

export const HUMAN_ASSIGNEE_SEGMENTS: PillTab<Exclude<IssueAssigneeChoice, "claude">>[] = (
  ["me", "unassigned"] as const
).map((choice) => ({ value: choice, label: ISSUE_ASSIGNEE_LABELS[choice] }));
