import { ActionButton } from "../../components/ActionButton";
import { ChoiceDropdown } from "../../components/ChoiceDropdown";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { MarkdownView } from "../../components/MarkdownView";
import { Notice } from "../../components/Notice";
import { SegmentedControl } from "../../components/SegmentedControl";
import { Text } from "../../components/Text";
import { TextArea } from "../../components/TextArea";
import { TextField } from "../../components/TextField";
import { BRAIN_CONTENT_LIMIT, BRAIN_EDITOR_TABS, BRAIN_GENERAL_KEY, BRAIN_MAX_WIDTH, BRAIN_TITLE_LIMIT } from "../../features/brain/constants";
import type { BrainEditorModel } from "../../features/brain/hooks/use-brain-editor";
import { BRAIN_EDITOR_LABELS as L } from "../../features/brain/labels";
import styles from "./Brain.module.css";

export interface ContextEditorProps {
  editor: BrainEditorModel;
  saveLabel?: string;
}

export function ContextEditor({ editor, saveLabel = L.save }: ContextEditorProps) {
  const { form, set, saving } = editor;
  const length = form.content.trim().length;
  const tooLong = length > BRAIN_CONTENT_LIMIT;
  return (
    <div className={styles.editor} style={{ maxWidth: BRAIN_MAX_WIDTH }} role="form" aria-label={L.content}>
      {editor.locked ? <Notice tone="info" message={L.locked} /> : null}
      {editor.conflict ? <Notice tone="warning" title={L.conflictTitle} message={L.conflictMessage} actionLabel={L.useSaved} onAction={editor.useSaved} /> : null}
      <div className={styles.fields}>
        <TextField
          className={styles.titleField}
          aria-label={L.title}
          placeholder={L.titlePlaceholder}
          value={form.title}
          maxLength={BRAIN_TITLE_LIMIT}
          readOnly={saving}
          data-private=""
          onChange={(title) => set({ title })}
        />
        <ChoiceDropdown
          ariaLabel={L.project}
          redact={form.projectId !== null}
          options={editor.options}
          value={form.projectId ?? BRAIN_GENERAL_KEY}
          disabled={saving}
          onChange={(projectId) => set({ projectId: projectId === BRAIN_GENERAL_KEY ? null : projectId })}
        />
        <SegmentedControl ariaLabel={L.view} options={BRAIN_EDITOR_TABS} value={editor.tab} onChange={editor.setTab} />
      </div>
      {editor.tab === "write" ? (
        <TextArea
          className={styles.text}
          mono
          aria-label={L.content}
          placeholder={L.contentPlaceholder}
          value={form.content}
          error={tooLong}
          readOnly={saving}
          data-private=""
          onChange={(content) => set({ content })}
        />
      ) : (
        <div className={styles.preview} data-private="">
          {length > 0 ? <MarkdownView text={form.content} /> : <Text color="text-tertiary">{L.emptyPreview}</Text>}
        </div>
      )}
      {editor.error ? <Notice tone="danger" title={L.saveFailed} message={editor.error} /> : null}
      <div className={styles.footer}>
        <Text variant="caption" color={tooLong ? "danger" : "text-tertiary"} tabular className={styles.counter}>
          {L.length(length, BRAIN_CONTENT_LIMIT)}
        </Text>
        <ActionButton variant="flat" label={L.cancel} disabled={saving} onClick={editor.cancel} />
        <ActionButton variant="primary" label={saveLabel} busy={saving} disabled={!editor.canSave} onClick={editor.save} />
      </div>
      <ConfirmDialog
        open={editor.discard.open}
        heading={L.discard.heading}
        body={L.discard.body}
        confirmLabel={L.discard.confirm}
        cancelLabel={L.discard.cancel}
        onConfirm={editor.discard.confirm}
        onClose={editor.discard.close}
      />
    </div>
  );
}
