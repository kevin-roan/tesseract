import { ActionButton } from "../../../../components/ActionButton";
import { SettingsActions } from "../../../../components/PreferenceRows";
import { PROVIDERS_LABELS as L } from "../labels";

export interface SaveActionsProps {
  dirty: boolean;
  saving: boolean;
  onSave(): void;
  onRevert(): void;
}

/** Shown while a group has unsaved changes. */
export function SaveActions({ dirty, saving, onSave, onRevert }: SaveActionsProps) {
  if (!dirty) return null;
  return (
    <SettingsActions>
      <ActionButton variant="flat" label={L.revert} disabled={saving} onClick={onRevert} />
      <ActionButton variant="primary" label={L.save} busy={saving} disabled={saving} onClick={onSave} />
    </SettingsActions>
  );
}
