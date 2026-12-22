import { DEFAULT_KEY_PREFIX } from "../../../../shared/keybindings";
import { ActionButton } from "../../../components/ActionButton";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { SettingsGroup } from "../../../components/PreferenceRows";
import { PreferencesPage } from "../shared/PreferencesPage";
import { AddKeybindingDialog } from "./AddKeybindingDialog";
import { useKeybindingsPreferences } from "./hooks/use-keybindings-preferences";
import { KeybindingList } from "./KeybindingList";
import { KeybindingsJsonDialog } from "./KeybindingsJsonDialog";
import { KeybindingsToolbar } from "./KeybindingsToolbar";
import { KeySettingRow } from "./KeySettingRow";
import { KEYBINDINGS_LABELS as L } from "./labels";
import { prefixError } from "./model/keys";
import { VimGroup } from "./VimGroup";

export default function KeybindingsPreferences() {
  const model = useKeybindingsPreferences();
  const { settings, dialog, rows } = model;
  if (model.loading) return null;
  return (
    <PreferencesPage>
      <SettingsGroup
        title={L.title}
        headerSuffix={<ActionButton variant="flat" size="dialog" label={L.resetAll} disabled={!model.changed} onClick={model.openReset} />}
        content={<KeybindingsToolbar query={rows.query} onQueryChange={rows.setQuery} onAdd={model.openAdd} onEditJson={model.openJson} />}
      />
      {rows.query.trim() === "" ? (
        <>
          <VimGroup settings={settings} onChange={model.set} />
          <SettingsGroup title={L.prefixGroup}>
            <KeySettingRow
              title={L.prefix}
              subtitle={L.prefixDetail}
              value={settings.keyPrefix}
              defaultValue={DEFAULT_KEY_PREFIX}
              clearable
              validate={prefixError}
              onChange={(keyPrefix) => model.set({ keyPrefix })}
            />
          </SettingsGroup>
        </>
      ) : null}
      <KeybindingList groups={rows.groups} editing={rows.editing} actions={rows.actions} />
      {dialog?.kind === "add" ? <AddKeybindingDialog settings={settings} command={dialog.command} onAdd={model.add} onClose={model.closeDialog} /> : null}
      {dialog?.kind === "json" ? <KeybindingsJsonDialog overrides={settings.keybindings} onSave={model.replace} onClose={model.closeDialog} /> : null}
      <ConfirmDialog
        open={dialog?.kind === "reset"}
        heading={L.resetHeading}
        body={L.resetBody}
        confirmLabel={L.resetAll}
        cancelLabel={L.cancel}
        onConfirm={model.resetAll}
        onClose={model.closeDialog}
      />
    </PreferencesPage>
  );
}
