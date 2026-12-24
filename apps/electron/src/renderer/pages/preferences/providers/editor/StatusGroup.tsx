import { PROVIDER_DRIVERS } from "@tesseract/protocol";
import { ActionButton } from "../../../../components/ActionButton";
import { IconButton } from "../../../../components/IconButton";
import { PreferenceRow, PropertyRow, SettingsGroup } from "../../../../components/PreferenceRows";
import { ToneDot } from "../../../../components/ToneDot";
import { providerStatus } from "../../../../features/providers";
import { LIST_LABELS, STATUS_LABELS as L } from "../labels";
import { loginCommand } from "../model";
import { useOpenLink } from "../use-open-link";
import { CommandRow } from "./CommandRow";
import type { ProviderGroupProps } from "./types";

export function StatusGroup({ provider, editor }: ProviderGroupProps) {
  const driver = PROVIDER_DRIVERS[provider.agent];
  const { headline, tone } = providerStatus(provider);
  const openLink = useOpenLink();
  return (
    <SettingsGroup title={provider.name}>
      <PreferenceRow
        role="status"
        prefix={<ToneDot tone={tone} />}
        title={headline}
        subtitle={provider.enabled ? provider.message : null}
        suffix={<IconButton icon="refresh" label={L.refresh(provider.name)} size={28} disabled={editor.refreshing} onClick={editor.refresh} />}
      />
      {provider.state === "not_installed" ? <CommandRow title={L.install} hint={L.installHint} command={driver.installCommand} /> : null}
      {provider.state === "signed_out" ? <CommandRow title={L.login} hint={L.loginHint} command={loginCommand(provider)} /> : null}
      {provider.version ? <PropertyRow title={L.version} value={LIST_LABELS.version(provider.version)} selectable /> : null}
      {provider.resolvedPath ? <PropertyRow title={L.path} value={provider.resolvedPath} selectable /> : null}
      <PreferenceRow
        title={L.docs}
        subtitle={L.docsFor(driver.label)}
        suffix={<ActionButton size="dialog" icon="external" label={L.openDocs} onClick={() => openLink(driver.docsUrl)} />}
      />
    </SettingsGroup>
  );
}
