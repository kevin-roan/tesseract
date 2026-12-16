import { SettingsGroup } from "../../components/PreferenceRows";
import { useSandboxTailnet } from "./hooks/use-sandbox-tailnet";
import { SANDBOX_TAILNET_LABELS as L } from "./labels";
import { SandboxTailnetRow } from "./SandboxTailnetRow";

/** A settings group for the sandbox's Tailscale login; renders nothing outside the tailscale mode. */
export function SandboxTailnetGroup() {
  const tailnet = useSandboxTailnet();
  if (!tailnet.view) return null;
  return (
    <SettingsGroup title={L.group}>
      <SandboxTailnetRow view={tailnet.view} busy={tailnet.busy} error={tailnet.error} onApprove={tailnet.approve} />
    </SettingsGroup>
  );
}
