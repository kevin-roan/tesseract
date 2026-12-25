import { EntryRow, PreferenceRow, PropertyRow, SettingsGroup } from "../../../../components/PreferenceRows";
import { AccentPicker } from "../../../../components/AccentPicker";
import { IDENTITY_LABELS as L } from "../labels";
import { SaveActions } from "./SaveActions";
import type { ProviderGroupProps } from "./types";

export function IdentityGroup({ provider, editor }: ProviderGroupProps) {
  const { draft } = editor;
  const name = draft.name ?? provider.name;
  const accentColor = draft.accentColor === undefined ? provider.accentColor : draft.accentColor;
  const renamed = name.trim() !== provider.name;
  const recolored = accentColor !== provider.accentColor;
  const dirty = renamed || recolored;
  const save = () => {
    if (!dirty || !name.trim() || editor.saving) return;
    void editor.save({ ...(renamed ? { name: name.trim() } : {}), ...(recolored ? { accentColor } : {}) }, "name", "accentColor");
  };
  return (
    <SettingsGroup title={L.title} actions={<SaveActions dirty={dirty} saving={editor.saving} onSave={save} onRevert={() => editor.revert("name", "accentColor")} />}>
      <EntryRow title={L.name} value={name} error={!name.trim()} onChange={(value) => editor.edit({ name: value })} onActivate={save} />
      <PreferenceRow title={L.accent} suffix={<AccentPicker value={accentColor} onChange={(value) => editor.edit({ accentColor: value })} />} />
      <PropertyRow title={L.id} value={provider.id} selectable />
    </SettingsGroup>
  );
}
