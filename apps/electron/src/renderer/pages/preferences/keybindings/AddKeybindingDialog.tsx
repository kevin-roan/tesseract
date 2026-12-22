import type { KeyBinding } from "../../../../shared/keybindings";
import type { KeymapSettings, ShortcutId } from "../../../app/shortcuts";
import { ChoiceDropdown } from "../../../components/ChoiceDropdown";
import { Combobox } from "../../../components/Combobox";
import { FieldGroup, FormDialog } from "../../../components/FormDialog";
import { KeyField } from "../../../components/KeyRecorder";
import { TextField } from "../../../components/TextField";
import { CUSTOM_WHEN } from "./constants";
import { COMMAND_OPTIONS, useAddKeybinding } from "./hooks/use-add-keybinding";
import { KEYBINDINGS_LABELS as L } from "./labels";
import { commandKeysError } from "./model/keys";
import { whenLabel } from "./model/when";
import { RowNote } from "./RowNote";
import styles from "./Keybindings.module.css";

export interface AddKeybindingDialogProps {
  settings: KeymapSettings;
  command: ShortcutId | null;
  onAdd(id: ShortcutId, binding: KeyBinding): void;
  onClose(): void;
}

export function AddKeybindingDialog({ settings, command, onAdd, onClose }: AddKeybindingDialogProps) {
  const form = useAddKeybinding(settings, command, onAdd, onClose);
  return (
    <FormDialog title={L.add} submitLabel={L.add} cancelLabel={L.cancel} submitDisabled={!form.ready} onSubmit={form.submit} onClose={onClose}>
      <FieldGroup title={L.command}>
        <Combobox label={L.command} placeholder={L.commandPlaceholder} emptyLabel={L.noCommand} options={COMMAND_OPTIONS} value={form.command} onChange={form.setCommand} />
      </FieldGroup>
      <FieldGroup title={L.keys}>
        <div className={styles.dialogKeys}>
          <KeyField
            label={L.keys}
            value={form.keys}
            shown={form.shown}
            emptyLabel={L.recordKeys}
            actionLabel={L.record(L.keys, form.shown || L.unassigned)}
            validate={(keys) => commandKeysError(form.command, keys)}
            editing={form.editing}
            onEditingChange={form.setEditing}
            onChange={form.setKeys}
          />
        </div>
        {form.warning ? <RowNote icon="warning" tone="warning" message={form.warning} /> : null}
      </FieldGroup>
      <FieldGroup title={L.when} description={form.isCustom ? L.whenHint : null} errors={[form.custom ? form.error : null]}>
        <ChoiceDropdown
          ariaLabel={L.when}
          options={[...form.presets.map((when) => ({ id: when, label: whenLabel(when) })), { id: CUSTOM_WHEN, label: L.custom }]}
          value={form.whenChoice}
          onChange={form.setWhenChoice}
          className={styles.whenChoice}
        />
        {form.isCustom ? (
          <TextField mono aria-label={L.whenEdit(L.add)} placeholder={L.whenPlaceholder} value={form.custom} error={form.error !== null} onChange={form.setCustom} />
        ) : null}
      </FieldGroup>
    </FormDialog>
  );
}
