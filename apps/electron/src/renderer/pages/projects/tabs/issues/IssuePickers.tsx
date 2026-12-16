import type { IssuePriority, IssueStatus } from "@tesseract/protocol";
import { useId, useMemo } from "react";
import { ChoiceDropdown } from "../../../../components/ChoiceDropdown";
import { ASSIGNEE_FIELD_LABELS, PROJECT_PICKER_LABELS } from "../../../../features/issues/labels";
import { projectChoiceId, projectChoices, projectFromChoice } from "../../../../features/issues/model";
import type { AssigneeValue, ProjectRef } from "../../../../features/issues/types";
import { PRIORITY_CHOICES, STATUS_CHOICES } from "./choices";
import { useAssigneeField } from "./hooks/use-assignee-field";
import { CREATE_LABELS as L } from "./labels";
import styles from "./IssueForm.module.css";

export interface IssuePickersProps {
  status: IssueStatus;
  priority: IssuePriority;
  assignee: AssigneeValue;
  people: readonly string[];
  onStatus(status: IssueStatus): void;
  onPriority(priority: IssuePriority): void;
  onAssignee(assignee: AssigneeValue): void;
  className?: string;
}

export function StatusPicker({ value, onChange, className }: { value: IssueStatus; onChange(status: IssueStatus): void; className?: string }) {
  return <ChoiceDropdown options={STATUS_CHOICES} value={value} onChange={onChange} ariaLabel={L.status} tooltip={L.status} className={className} />;
}

export function PriorityPicker({ value, onChange, className }: { value: IssuePriority; onChange(priority: IssuePriority): void; className?: string }) {
  return <ChoiceDropdown options={PRIORITY_CHOICES} value={value} onChange={onChange} ariaLabel={L.priority} tooltip={L.priority} className={className} />;
}

export interface AssigneePickerProps {
  value: AssigneeValue;
  people: readonly string[];
  onChange(assignee: AssigneeValue): void;
  className?: string;
}

export function AssigneePicker({ value, people, onChange, className }: AssigneePickerProps) {
  const field = useAssigneeField(value, people, onChange);
  const listId = useId();
  return (
    <span className={styles.assigneeField}>
      <ChoiceDropdown
        options={field.options}
        value={field.selected}
        onChange={field.pick}
        ariaLabel={ASSIGNEE_FIELD_LABELS.field}
        tooltip={ASSIGNEE_FIELD_LABELS.field}
        className={className}
      />
      {field.naming ? (
        <>
          <input
            className={styles.nameInput}
            autoFocus
            value={field.text}
            placeholder={ASSIGNEE_FIELD_LABELS.namePlaceholder}
            aria-label={ASSIGNEE_FIELD_LABELS.nameField}
            list={people.length > 0 ? listId : undefined}
            onChange={(event) => field.setText(event.target.value)}
            onKeyDown={field.onKeyDown}
            onBlur={field.commit}
          />
          {people.length > 0 ? (
            <datalist id={listId}>
              {people.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          ) : null}
        </>
      ) : null}
    </span>
  );
}

export interface ProjectPickerProps {
  projects: readonly ProjectRef[];
  value: string | null;
  onChange(projectId: string | null): void;
  className?: string;
}

export function ProjectPicker({ projects, value, onChange, className }: ProjectPickerProps) {
  const options = useMemo(() => projectChoices(projects), [projects]);
  return (
    <ChoiceDropdown
      options={options}
      value={projectChoiceId(value)}
      onChange={(id) => {
        const next = projectFromChoice(id);
        if (next !== value) onChange(next);
      }}
      ariaLabel={PROJECT_PICKER_LABELS.field}
      tooltip={PROJECT_PICKER_LABELS.field}
      className={className}
    />
  );
}

export function IssuePickers({ status, priority, assignee, people, onStatus, onPriority, onAssignee, className }: IssuePickersProps) {
  return (
    <>
      <StatusPicker value={status} onChange={onStatus} className={className} />
      <PriorityPicker value={priority} onChange={onPriority} className={className} />
      <AssigneePicker value={assignee} people={people} onChange={onAssignee} className={className} />
    </>
  );
}
