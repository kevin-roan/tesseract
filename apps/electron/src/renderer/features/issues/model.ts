import { ISSUE_CLOSED_STATUSES, LIMITS, type Issue, type IssueStatus, type Project, type UpdateIssue } from "@tesseract/protocol";
import type { ChoiceOption } from "../../components/ChoiceDropdown";
import { ALL_PROJECTS_CHOICE, NEW_PERSON_CHOICE, NO_PROJECT_CHOICE, PERSON_CHOICE_PREFIX, UNASSIGNED } from "./constants";
import { ASSIGNEE_FIELD_LABELS, ISSUES_PAGE_LABELS, PROJECT_PICKER_LABELS } from "./labels";
import type { AssigneeFilter, AssigneeValue, ProjectRef } from "./types";

type AssigneeFields = Pick<Issue, "assignee" | "assigneeName">;

export function normalizePersonName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, LIMITS.maxIssueAssigneeNameLength);
}

export function assigneeValue(issue: AssigneeFields): AssigneeValue {
  if (issue.assignee === "person") return { assignee: "person", name: issue.assigneeName };
  return { assignee: issue.assignee, name: null };
}

export function assigneeLabel(value: AssigneeValue): string {
  if (value.assignee === "person") return value.name || ASSIGNEE_FIELD_LABELS.someone;
  if (value.assignee === "claude") return ASSIGNEE_FIELD_LABELS.claude;
  return value.assignee === "me" ? ASSIGNEE_FIELD_LABELS.me : ASSIGNEE_FIELD_LABELS.unassigned;
}

export function personValue(name: string): AssigneeValue | null {
  const normalized = normalizePersonName(name);
  return normalized ? { assignee: "person", name: normalized } : null;
}

export function sameAssignee(a: AssigneeValue, b: AssigneeValue): boolean {
  return a.assignee === b.assignee && (a.assignee !== "person" || a.name === b.name);
}

export function knownPeople(issues: readonly AssigneeFields[]): string[] {
  const names = new Map<string, string>();
  for (const issue of issues) {
    const name = issue.assignee === "person" && issue.assigneeName ? normalizePersonName(issue.assigneeName) : "";
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

export function assigneeChoiceId(value: AssigneeValue): string {
  if (value.assignee === "person") return value.name ? `${PERSON_CHOICE_PREFIX}${value.name}` : NEW_PERSON_CHOICE;
  return value.assignee ?? "none";
}

export function assigneeFromChoice(id: string): AssigneeValue | null {
  if (id === NEW_PERSON_CHOICE) return null;
  if (id.startsWith(PERSON_CHOICE_PREFIX)) return personValue(id.slice(PERSON_CHOICE_PREFIX.length));
  if (id === "me" || id === "claude") return { assignee: id, name: null };
  return UNASSIGNED;
}

export function assigneeChoices(people: readonly string[], current: AssigneeValue = UNASSIGNED): ChoiceOption[] {
  const names = current.assignee === "person" && current.name && !people.includes(current.name) ? [...people, current.name] : people;
  return [
    { id: "none", label: ASSIGNEE_FIELD_LABELS.unassigned },
    { id: "me", label: ASSIGNEE_FIELD_LABELS.me },
    { id: "claude", label: ASSIGNEE_FIELD_LABELS.claude },
    ...names.map((name) => ({ id: `${PERSON_CHOICE_PREFIX}${name}`, label: name })),
    { id: NEW_PERSON_CHOICE, label: ASSIGNEE_FIELD_LABELS.someoneElse },
  ];
}

export function assigneeUpdate(value: AssigneeValue): UpdateIssue {
  if (value.assignee === "person") return value.name ? { assignee: "person", assigneeName: value.name } : { assignee: null, assigneeName: null };
  return { assignee: value.assignee, assigneeName: null };
}

export function matchesAssignee(issue: Pick<Issue, "assignee">, filter: AssigneeFilter): boolean {
  if (filter === "all") return true;
  if (filter === "people") return issue.assignee === "person";
  return issue.assignee === filter;
}

export function projectChoiceId(projectId: string | null): string {
  return projectId ?? NO_PROJECT_CHOICE;
}

export function projectFromChoice(id: string): string | null {
  return id === NO_PROJECT_CHOICE || id === ALL_PROJECTS_CHOICE ? null : id;
}

export function matchesProject(issue: Pick<Issue, "projectId">, choice: string): boolean {
  if (choice === ALL_PROJECTS_CHOICE) return true;
  return issue.projectId === projectFromChoice(choice);
}

export function projectRefs(projects: readonly Pick<Project, "id" | "name">[]): ProjectRef[] {
  return projects
    .map((project) => ({ id: project.id, name: project.name || project.id }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

export function projectChoices(projects: readonly ProjectRef[], withAll = false): ChoiceOption[] {
  return [
    ...(withAll ? [{ id: ALL_PROJECTS_CHOICE, label: ISSUES_PAGE_LABELS.allProjects }] : []),
    ...projects.map((project) => ({ id: project.id, label: project.name })),
    { id: NO_PROJECT_CHOICE, label: PROJECT_PICKER_LABELS.noProject },
  ];
}

export function filterIssues<T extends Issue>(issues: readonly T[], project: string, assignee: AssigneeFilter): T[] {
  return issues.filter((issue) => matchesProject(issue, project) && matchesAssignee(issue, assignee));
}

export function countOpen(issues: readonly Pick<Issue, "status">[]): number {
  return issues.filter((issue) => !(ISSUE_CLOSED_STATUSES as readonly IssueStatus[]).includes(issue.status)).length;
}

/** Open issues assigned to Claude whose last run failed or was cancelled (for example after a session limit). */
export function retryableIssues<T extends Pick<Issue, "status" | "assignee" | "agentState">>(issues: readonly T[]): T[] {
  return issues.filter(
    (issue) =>
      issue.assignee === "claude" &&
      (issue.agentState === "failed" || issue.agentState === "cancelled") &&
      !(ISSUE_CLOSED_STATUSES as readonly IssueStatus[]).includes(issue.status),
  );
}

export function filtersActive(project: string, assignee: AssigneeFilter): boolean {
  return project !== ALL_PROJECTS_CHOICE || assignee !== "all";
}
