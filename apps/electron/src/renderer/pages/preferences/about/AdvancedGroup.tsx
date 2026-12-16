import { ButtonRow, SettingsGroup, SwitchRow } from "../../../components/PreferenceRows";
import { useSandboxFeature } from "./hooks/use-sandbox-feature";
import { ABOUT_LABELS } from "./labels";

export function AdvancedGroup() {
  const feature = useSandboxFeature();
  const A = ABOUT_LABELS.advanced;
  return (
    <SettingsGroup title={A.title} description={A.description}>
      <SwitchRow
        title={A.sandbox}
        subtitle={feature.forced ? A.sandboxForced : A.sandboxSubtitle}
        checked={feature.checked}
        disabled={feature.forced || feature.busy}
        onChange={feature.set}
      />
      {feature.pendingRelaunch ? <ButtonRow title={A.relaunchTitle} subtitle={A.relaunchSubtitle} label={A.relaunch} onActivate={feature.relaunch} /> : null}
    </SettingsGroup>
  );
}
