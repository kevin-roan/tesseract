import { useMemo } from "react";
import { ActionButton } from "../../components/ActionButton";
import { ChipGroup } from "../../components/Chip";
import { ChoiceDropdown } from "../../components/ChoiceDropdown";
import { SegmentedControl } from "../../components/SegmentedControl";
import { ListToolbar } from "../../components/ListToolbar";
import { Text } from "../../components/Text";
import { ASSIGNEE_FILTER_CHOICES } from "../../features/issues/choices";
import { ISSUES_PAGE_LABELS as L } from "../../features/issues/labels";
import { projectChoices } from "../../features/issues/model";
import type { AssigneeFilter, ProjectRef } from "../../features/issues/types";
import { LAYOUT_CHOICES } from "../projects/tabs/issues/choices";
import { ISSUES_LABELS } from "../projects/tabs/issues/labels";
import type { IssueLayout } from "../projects/tabs/issues/types";
import { CREATE_ISSUE_KEY } from "../projects/tabs/issues/constants";
import styles from "./IssuesPage.module.css";

export interface IssuesFiltersProps {
  projects: readonly ProjectRef[];
  project: string;
  assignee: AssigneeFilter;
  shown: number;
  open: number;
  layout: IssueLayout;
  onProject(project: string): void;
  onAssignee(assignee: AssigneeFilter): void;
  onLayout(layout: IssueLayout): void;
  onCreate(): void;
}

export function IssuesFilters({ projects, project, assignee, shown, open, layout, onProject, onAssignee, onLayout, onCreate }: IssuesFiltersProps) {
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
          <SegmentedControl options={LAYOUT_CHOICES} value={layout} onChange={onLayout} ariaLabel={ISSUES_LABELS.layout} />
          <ActionButton className={styles.newIssue} variant="primary" size="sm" icon="add" label={L.newIssue} shortcut={CREATE_ISSUE_KEY.toUpperCase()} onClick={onCreate} />
        </>
      }
    />
  );
}
