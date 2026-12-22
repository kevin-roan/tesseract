import { AccountDevicesBridge } from "@/features/account-devices";
import { useIslandActions } from "@/features/island/hooks/use-island-actions";
import SandboxEventsBridge from "@/features/sandbox/components/sandbox-events-bridge";
import { TailnetBridge } from "@/features/tailnet";

const IslandActionsBridge = () => {
  useIslandActions();
  return null;
};

/** What the full app mounts once; the window only needs its own while that is not running. */
const AppBridges = () => (
  <>
    <TailnetBridge />
    <AccountDevicesBridge />
    <SandboxEventsBridge />
    <IslandActionsBridge />
  </>
);

export default AppBridges;
