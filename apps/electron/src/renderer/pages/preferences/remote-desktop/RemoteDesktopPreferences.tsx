import { ButtonRow, PreferenceRow, SettingsGroup } from "../../../components/PreferenceRows";
import { RadioRows } from "../../../components/RadioRows";
import { PreferencesPage } from "../shared/PreferencesPage";
import { PropertyList } from "../shared/PropertyList";
import { RefreshButton } from "../shared/RefreshButton";
import { MAC_PERMISSIONS } from "./constants";
import { PERMISSION_LABELS, REMOTE_DESKTOP_LABELS as L } from "./labels";
import { platformNotes, POLICY_CHOICES, statusItems } from "./model";
import { useRemoteDesktopPreferences } from "./use-remote-desktop-preferences";

export default function RemoteDesktopPreferences() {
  const model = useRemoteDesktopPreferences();
  const notes = platformNotes(model.state);
  return (
    <PreferencesPage>
      <SettingsGroup title={L.policyGroup} description={L.policyDescription} listRole="radiogroup">
        <RadioRows choices={POLICY_CHOICES} value={model.policy} busy={model.busy} onSelect={model.setPolicy} />
      </SettingsGroup>
      <SettingsGroup title={L.statusGroup} headerSuffix={<RefreshButton onClick={model.refresh} />}>
        <PropertyList items={statusItems(model.state)} />
      </SettingsGroup>
      {model.state?.platform === "darwin" ? (
        <SettingsGroup title={L.permissionsGroup}>
          {MAC_PERMISSIONS.map((permission) => (
            <ButtonRow key={permission} {...PERMISSION_LABELS[permission]} label={L.open} onActivate={() => model.openPermission(permission)} />
          ))}
        </SettingsGroup>
      ) : null}
      {notes.length > 0 ? (
        <SettingsGroup title={L.notesGroup}>
          {notes.map((note) => (
            <PreferenceRow key={note.title} title={note.title} subtitle={note.subtitle} />
          ))}
        </SettingsGroup>
      ) : null}
    </PreferencesPage>
  );
}
