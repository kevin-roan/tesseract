import { ActionButton } from "../../../components/ActionButton";
import { EntryRow, PreferenceRow, SettingsActions, SettingsGroup } from "../../../components/PreferenceRows";
import { StatusBadge } from "../../../components/StatusBadge";
import { PreferencesPage } from "../shared/PreferencesPage";
import { DYNAMIC_ISLAND_LABELS as L } from "./labels";
import { useDynamicIsland } from "./use-dynamic-island";

export default function DynamicIslandPreferences() {
  const island = useDynamicIsland();
  const { activeKeyId } = island;
  return (
    <PreferencesPage>
      <SettingsGroup
        title={L.group}
        description={L.description}
        actions={
          <SettingsActions>
            {activeKeyId ? <ActionButton variant="destructive" label={L.turnOff} disabled={!island.ready} onClick={island.turnOff} /> : null}
            <ActionButton variant="primary" label={L.save} disabled={!island.canSave} onClick={island.save} />
          </SettingsActions>
        }
      >
        <PreferenceRow
          title={L.status}
          subtitle={island.problem ?? (activeKeyId ? L.onDetail(activeKeyId) : L.offDetail)}
          suffix={<StatusBadge label={activeKeyId ? L.on : L.off} tone={activeKeyId ? "success" : "neutral"} />}
        />
        <EntryRow title={L.keyFile} subtitle={L.keyFileHelp} mono placeholder={L.keyFilePlaceholder} value={island.keyFile} onChange={island.setKeyFile} onActivate={island.save} disabled={!island.ready} />
        <EntryRow title={L.teamId} subtitle={L.teamIdHelp} mono value={island.teamId} onChange={island.setTeamId} onActivate={island.save} disabled={!island.ready} />
      </SettingsGroup>
    </PreferencesPage>
  );
}
