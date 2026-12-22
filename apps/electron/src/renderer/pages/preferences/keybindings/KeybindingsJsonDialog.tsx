import type { KeybindingOverrides } from "../../../../shared/keybindings";
import { FieldGroup, FormDialog } from "../../../components/FormDialog";
import { TextArea } from "../../../components/TextArea";
import { KEYBINDINGS_JSON_ROWS, KEYBINDINGS_JSON_WIDTH } from "./constants";
import { useJsonEditor } from "./hooks/use-json-editor";
import { KEYBINDINGS_LABELS as L } from "./labels";

export interface KeybindingsJsonDialogProps {
  overrides: KeybindingOverrides;
  onSave(overrides: KeybindingOverrides): void;
  onClose(): void;
}

export function KeybindingsJsonDialog({ overrides, onSave, onClose }: KeybindingsJsonDialogProps) {
  const editor = useJsonEditor(overrides, onSave, onClose);
  return (
    <FormDialog
      title={L.jsonTitle}
      subtitle={L.jsonSubtitle}
      width={KEYBINDINGS_JSON_WIDTH}
      submitLabel={L.save}
      cancelLabel={L.cancel}
      submitDisabled={!editor.valid}
      onSubmit={editor.save}
      onClose={onClose}
    >
      <FieldGroup errors={editor.errors}>
        <TextArea mono rows={KEYBINDINGS_JSON_ROWS} aria-label={L.jsonField} placeholder={L.jsonPlaceholder} value={editor.text} onChange={editor.setText} error={!editor.valid} />
      </FieldGroup>
    </FormDialog>
  );
}
