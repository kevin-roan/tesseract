import { usePreferencesRoute } from "../../../app/navigation";
import { featureEnabled } from "../../../app/runtime";
import { PairDialog, type PairTarget } from "../../../components/PairDialog";
import { useAccountState } from "../../../features/account/hooks/use-account-state";
import { useHostTailnetState } from "../../../features/account/hooks/use-host-tailnet";
import { signedInAs } from "../../../features/account/model";
import { useMasterHost } from "../../../features/master-host/hooks/use-master-host";
import { useDirectPairing } from "../host-shell/use-direct-pairing";
import { useHostShell } from "../host-shell/use-host-shell";
import { useSandboxPairing } from "../host-shell/use-sandbox-pairing";

export interface PairPhoneDialogProps {
  open: boolean;
  target: PairTarget;
  onClose(): void;
}

export function PairPhoneDialog({ open, target, onClose }: PairPhoneDialogProps) {
  const host = useHostShell();
  const master = useMasterHost();
  const sandbox = useSandboxPairing();
  const direct = useDirectPairing(open);
  const account = signedInAs(useAccountState(), useHostTailnetState());
  const { openPreferences } = usePreferencesRoute();
  return (
    <PairDialog
      open={open}
      initialTarget={target}
      direct={direct}
      sandbox={sandbox}
      account={account}
      host={host.state}
      master={featureEnabled("sandbox") ? master.state : undefined}
      onClose={onClose}
      onOpenPreferences={() => {
        onClose();
        openPreferences(target === "host" ? "host-shell" : "connection");
      }}
      onStartHost={() => host.setServe(true)}
      onRefreshHost={host.refresh}
      onLinkMaster={master.link}
      onUnlinkMaster={master.unlink}
      onRefreshMaster={featureEnabled("sandbox") ? master.refresh : undefined}
      onSavePin={host.savePin}
    />
  );
}
