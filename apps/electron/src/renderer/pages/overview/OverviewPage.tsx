import { useSandboxUi } from "../../app/connection";
import { HostOverview } from "./HostOverview";
import { SandboxOverview } from "./SandboxOverview";

export default function OverviewPage() {
  return useSandboxUi() ? <SandboxOverview /> : <HostOverview />;
}
