import { ActionButton } from "../../../../components/ActionButton";
import { PreferenceRow, SettingsGroup } from "../../../../components/PreferenceRows";
import { ENV_LABELS as L } from "../labels";
import { EnvVarRow } from "./EnvVarRow";
import { SaveActions } from "./SaveActions";
import type { ProviderGroupProps } from "./types";
import { useEnvEditor } from "./use-env-editor";

export function EnvGroup({ provider, editor }: ProviderGroupProps) {
  const env = useEnvEditor({ provider, editor });
  return (
    <SettingsGroup
      title={L.title}
      description={L.description}
      headerSuffix={<ActionButton icon="add" label={L.add} onClick={env.add} />}
      actions={<SaveActions dirty={env.dirty} saving={editor.saving} onSave={env.save} onRevert={env.revert} />}
    >
      {env.rows.length === 0 ? <PreferenceRow title={L.empty} disabled /> : null}
      {env.rows.map((row) => (
        <EnvVarRow
          key={row.key}
          row={row}
          error={env.errorOf(row.key)}
          autoFocus={row.key === env.addedKey}
          onChange={(patch) => env.change(row.key, patch)}
          onRemove={() => env.remove(row.key)}
          onSubmit={env.save}
        />
      ))}
    </SettingsGroup>
  );
}
