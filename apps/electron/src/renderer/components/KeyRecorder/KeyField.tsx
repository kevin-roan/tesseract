import { InlineEdit } from "../InlineEdit";
import { Kbd } from "../Kbd";
import { Text } from "../Text";
import { KeyRecorder } from "./KeyRecorder";
import { KEY_RECORDER_LABELS as L } from "./labels";
import { useKeyField, type KeyEditMode } from "./use-key-field";
import type { KeyRecorderOptions } from "./use-key-recorder";
import styles from "./KeyRecorder.module.css";

export interface KeyFieldProps extends Pick<KeyRecorderOptions, "maxStrokes" | "format" | "validate"> {
  label: string;
  /** The keys as they are stored, which is what the text form edits. */
  value: string;
  /** The keys drawn on the caps, when they differ from `value`. */
  shown?: string;
  emptyLabel: string;
  actionLabel: string;
  textHint?: string;
  editing: KeyEditMode | null;
  onEditingChange(editing: KeyEditMode | null): void;
  onChange(keys: string): void;
}

/** Key caps that turn into a recorder, or a text field, in place. */
export function KeyField({ label, value, shown = value, emptyLabel, actionLabel, textHint = L.textHint, editing, onEditingChange, onChange, maxStrokes, format, validate }: KeyFieldProps) {
  const buttonRef = useKeyField(editing);
  const cancel = () => onEditingChange(null);
  const save = (keys: string) => {
    onEditingChange(null);
    onChange(keys);
  };
  if (editing === "record") {
    return <KeyRecorder label={label} maxStrokes={maxStrokes} format={format} validate={validate} onConfirm={save} onCancel={cancel} onType={() => onEditingChange("text")} />;
  }
  if (editing === "text") {
    return <InlineEdit mono label={L.text(label)} hint={textHint} initial={value} validate={validate} onSubmit={save} onCancel={cancel} className={styles.text} />;
  }
  return (
    <button ref={buttonRef} type="button" aria-label={actionLabel} className={styles.keys} onClick={() => onEditingChange("record")}>
      {shown ? (
        <Kbd keys={shown} />
      ) : (
        <Text variant="caption" color="text-tertiary">
          {emptyLabel}
        </Text>
      )}
    </button>
  );
}
