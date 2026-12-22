import { useId } from "react";
import { cx } from "../../lib/cx";
import { IconButton } from "../IconButton";
import { Text } from "../Text";
import { TextField } from "../TextField";
import { INLINE_EDIT_LABELS } from "./labels";
import { useInlineEdit, type InlineEditOptions } from "./use-inline-edit";
import styles from "./InlineEdit.module.css";

export interface InlineEditProps extends InlineEditOptions {
  label: string;
  hint?: string;
  placeholder?: string;
  mono?: boolean;
  className?: string;
}

/** A one-line field that replaces a value in place: Enter saves, Escape cancels. */
export function InlineEdit({ label, hint, placeholder, mono = false, className, ...options }: InlineEditProps) {
  const edit = useInlineEdit(options);
  const noteId = useId();
  const note = edit.error ?? hint;
  return (
    <div className={cx(styles.edit, className)}>
      <div className={styles.controls}>
        <TextField
          inputRef={edit.inputRef}
          size="sm"
          mono={mono}
          value={edit.value}
          onChange={edit.change}
          error={edit.error !== null}
          placeholder={placeholder}
          aria-label={label}
          aria-describedby={note ? noteId : undefined}
          className={styles.field}
        />
        <IconButton icon="check" label={INLINE_EDIT_LABELS.save} size={24} onClick={edit.submit} />
        <IconButton icon="close" label={INLINE_EDIT_LABELS.cancel} size={24} onClick={options.onCancel} />
      </div>
      {note ? (
        <span id={noteId} role={edit.error ? "alert" : undefined}>
          <Text variant="caption" color={edit.error ? "danger" : "text-tertiary"} wrap lines={null}>
            {note}
          </Text>
        </span>
      ) : null}
    </div>
  );
}
