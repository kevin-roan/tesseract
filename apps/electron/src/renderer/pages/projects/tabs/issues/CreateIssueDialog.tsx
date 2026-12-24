import type { Issue, IssueStatus } from "@tesseract/protocol";
import { useRef } from "react";
import { useMediaPaste } from "../../../../features/issues/hooks/use-media-paste";
import { FieldGroup, FormDialog, TitleEntry } from "../../../../components/FormDialog";
import type { ProjectRef } from "../../../../features/issues/types";
import { ClaudeCallout } from "./ClaudeCallout";
import { CREATE_DIALOG_WIDTH } from "./constants";
import { useCreateIssue } from "./hooks/use-create-issue";
import { IssuePickers, ProjectPicker } from "./IssuePickers";
import { CREATE_LABELS as L } from "./labels";
import { LabelsEditor } from "./LabelsEditor";
import type { IssueDraft } from "./types";
import styles from "./IssueForm.module.css";

export interface CreateIssueDialogProps {
  open: boolean;
  projectName?: string;
  projects?: readonly ProjectRef[];
  initialProjectId: string | null;
  initialStatus: IssueStatus | null;
  labelSuggestions: readonly string[];
  people: readonly string[];
  onCreate(draft: IssueDraft): Promise<Issue | null>;
  onClose(): void;
}

export function CreateIssueDialog({
  open,
  projectName,
  projects,
  initialProjectId,
  initialStatus,
  labelSuggestions,
  people,
  onCreate,
  onClose,
}: CreateIssueDialogProps) {
  const form = useCreateIssue(open, initialStatus, initialProjectId, onCreate);
  const { draft, set } = form;
  const description = useRef<HTMLTextAreaElement>(null);
  const media = useMediaPaste(description, set.description);
  return (
    <FormDialog
      open={open}
      title={L.title}
      context={projectName && !projects ? { label: projectName, icon: "project" } : undefined}
      width={CREATE_DIALOG_WIDTH}
      submitLabel={L.create}
      cancelLabel={L.cancel}
      busy={form.busy}
      submitDisabled={!form.valid}
      onSubmit={() => void form.submit()}
      onClose={onClose}
    >
      <FieldGroup>
        <TitleEntry
          data-autofocus=""
          aria-label={L.titleField}
          placeholder={L.titlePlaceholder}
          value={draft.title}
          onChange={(event) => set.title(event.target.value)}
        />
        <textarea
          ref={description}
          {...media}
          className={styles.description}
          aria-label={L.descriptionField}
          placeholder={L.descriptionPlaceholder}
          value={draft.description}
          rows={5}
          onChange={(event) => set.description(event.target.value)}
        />
      </FieldGroup>
      <ClaudeCallout assigned={draft.assignee.assignee === "claude"} hint={form.hint} choice={draft.choice} onChange={set.claude} onChoice={set.choice} />
      <div className={styles.properties}>
        {projects ? <ProjectPicker projects={projects} value={draft.projectId} onChange={set.project} /> : null}
        <IssuePickers
          status={form.status}
          priority={draft.priority}
          assignee={draft.assignee}
          people={people}
          onStatus={set.status}
          onPriority={set.priority}
          onAssignee={set.assignee}
        />
        <LabelsEditor labels={draft.labels} suggestions={labelSuggestions} onChange={set.labels} />
      </div>
    </FormDialog>
  );
}
