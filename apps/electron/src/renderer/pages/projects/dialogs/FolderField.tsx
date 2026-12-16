import { useState } from "react";
import { ActionButton } from "../../../components/ActionButton";
import { FieldGroup, FormEntry, FormField } from "../../../components/FormDialog";
import type { DraftField } from "../../../features/projects/hooks/use-draft-fields";
import { FOLDER_LABELS } from "../../../features/projects/labels";
import { FolderBrowser } from "./FolderBrowser";
import styles from "./dialogs.module.css";

export interface FolderFieldProps {
  field: DraftField;
  errors: readonly string[];
  onPick: (() => void) | null;
  onSelect(path: string): void;
}

/** `onPick` opens the native folder dialog (this computer); without it the folders are browsed over the controller. */
export function FolderField({ field, errors, onPick, onSelect }: FolderFieldProps) {
  const [browsing, setBrowsing] = useState(false);
  const select = (path: string) => {
    setBrowsing(false);
    onSelect(path);
  };
  return (
    <>
      <FieldGroup description={FOLDER_LABELS.hint} errors={[...errors]}>
        <div className={styles.titleRow}>
          <FormField label={FOLDER_LABELS.path}>
            <FormEntry monospace spellCheck={false} {...field} />
          </FormField>
          <ActionButton size="sm" variant="secondary" icon="folder" label={FOLDER_LABELS.browse} onClick={onPick ?? (() => setBrowsing(!browsing))} />
        </div>
      </FieldGroup>
      {browsing ? <FolderBrowser onSelect={select} /> : null}
    </>
  );
}
