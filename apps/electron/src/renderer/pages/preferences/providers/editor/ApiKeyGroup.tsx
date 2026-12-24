import { ActionButton } from "../../../../components/ActionButton";
import { EntryRow, SettingsActions, SettingsGroup } from "../../../../components/PreferenceRows";
import { hasApiKey, withApiKey } from "../env-model";
import { API_KEY_LABELS as L, PROVIDERS_LABELS } from "../labels";
import type { ProviderGroupProps } from "./types";

export function ApiKeyGroup({ provider, editor, variable }: ProviderGroupProps & { variable: string }) {
  const saved = hasApiKey(provider);
  const key = editor.draft.apiKey ?? "";
  const canSave = key.trim() !== "" && !editor.saving;
  const save = () => {
    if (canSave) void editor.save({ env: withApiKey(provider, key.trim()) }, "apiKey");
  };
  return (
    <SettingsGroup
      title={L.title}
      description={L.description(variable)}
      actions={
        saved || key ? (
          <SettingsActions>
            {saved ? (
              <ActionButton variant="destructive" label={L.remove} disabled={editor.saving} onClick={() => void editor.save({ env: withApiKey(provider, null) })} />
            ) : null}
            <ActionButton variant="primary" label={PROVIDERS_LABELS.save} disabled={!canSave} onClick={save} />
          </SettingsActions>
        ) : null
      }
    >
      <EntryRow
        title={L.field}
        subtitle={saved ? L.saved : L.missing}
        password
        mono
        autoComplete="off"
        placeholder={saved ? L.savedPlaceholder : L.placeholder}
        value={key}
        onChange={(apiKey) => editor.edit({ apiKey })}
        onActivate={save}
      />
    </SettingsGroup>
  );
}
