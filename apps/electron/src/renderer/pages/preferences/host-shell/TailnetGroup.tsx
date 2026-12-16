import { ButtonRow, PreferenceRow, SettingsGroup } from "../../../components/PreferenceRows";
import { RadioRows } from "../../../components/RadioRows";
import { TailscaleSignInRow } from "../../../features/account/TailscaleSignInRow";
import { HOST_SHELL_LABELS } from "./labels";
import { taildropSubtitle, tailnetStatusText } from "./model";
import { TAILNET_MODE_CHOICES, useHostTailnet } from "./use-host-tailnet";

const L = HOST_SHELL_LABELS.tailnet;

/** Host shell and host workspace on the Tesseract Network (bundled tesseract-tailnet, Sign in with Tailscale). */
export function TailnetGroup() {
  const tailnet = useHostTailnet();
  const state = tailnet.state;
  const taildrop = state ? taildropSubtitle(state) : null;
  return (
    <>
      <SettingsGroup title={L.title} description={L.description} listRole="radiogroup">
        <RadioRows choices={TAILNET_MODE_CHOICES} value={state?.mode ?? null} busy={!state || tailnet.busy} onSelect={tailnet.setMode} />
      </SettingsGroup>
      <SettingsGroup>
        {state?.control === "tailscale" ? <TailscaleSignInRow /> : null}
        {state?.enabled ? (
          <ButtonRow title={L.statusTitle} subtitle={tailnetStatusText(state)} label={L.restart} busy={tailnet.busy} disabled={tailnet.busy} onActivate={tailnet.restart} />
        ) : state ? (
          <PreferenceRow title={L.statusTitle} subtitle={tailnetStatusText(state)} />
        ) : null}
        {taildrop ? <ButtonRow title={L.taildrop.title} subtitle={taildrop} label={L.taildrop.open} onActivate={tailnet.openTaildrop} /> : null}
      </SettingsGroup>
    </>
  );
}
