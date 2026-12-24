import { usePreferencesRoute } from "../../../../app/navigation";
import { ButtonRow, SettingsGroup } from "../../../../components/PreferenceRows";
import { STATUS_LABELS as L } from "../labels";

export function ClaudeAccountsGroup() {
  const { openPreferences } = usePreferencesRoute();
  return (
    <SettingsGroup>
      <ButtonRow title={L.claudeAccounts} subtitle={L.claudeAccountsHint} label={L.openClaude} onActivate={() => openPreferences("claude")} />
    </SettingsGroup>
  );
}
