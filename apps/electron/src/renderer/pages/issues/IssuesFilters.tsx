import { useMemo } from "react";
import { ActionButton } from "../../components/ActionButton";
import { ChipGroup } from "../../components/Chip";
import { ChoiceDropdown } from "../../components/ChoiceDropdown";
import { ListToolbar } from "../../components/ListToolbar";
import { Text } from "../../components/Text";
import { ASSIGNEE_FILTER_CHOICES } from "../../features/issues/choices";
import { ISSUES_PAGE_LABELS as L } from "../../features/issues/labels";
import { projectChoices } from "../../features/issues/model";
import type { AssigneeFilter, ProjectRef } from "../../features/issues/types";
import { CREATE_ISSUE_KEY } from "../projects/tabs/issues/constants";

export interface IssuesFiltersProps {
  projects: readonly ProjectRef[];
  project: string;
  assignee: AssigneeFilter;
  shown: number;
  open: number;
  onProject(project: string): void;
  onAssignee(assignee: AssigneeFilter): void;
  onCreate(): void;
}

export function IssuesFilters({ projects, project, assignee, shown, open, onProject, onAssignee, onCreate }: IssuesFiltersProps) {
  const projectOptions = useMemo(() => projectChoices(projects, true), [projects]);
  return (
    <ListToolbar
      label={L.filters}
      start={
        <>
          <ChoiceDropdown options={projectOptions} value={project} onChange={onProject} variant="toolbar" ariaLabel={L.project} tooltip={L.project} />
          <ChipGroup options={ASSIGNEE_FILTER_CHOICES} value={assignee} onChange={onAssignee} ariaLabel={L.assignee} size="filter" spacing="compact" />
        </>
      }
      end={
        <>
          <Text variant="caption" color="text-tertiary" tabular>
            {L.count(shown, open)}
          </Text>
          <ActionButton variant="primary" size="sm" icon="add" label={L.newIssue} shortcut={CREATE_ISSUE_KEY.toUpperCase()} onClick={onCreate} />
        </>
      }
    />
  );
}
