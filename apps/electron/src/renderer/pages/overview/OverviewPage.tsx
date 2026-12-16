import { featureEnabled } from "../../app/runtime";
import { HostOverview } from "./HostOverview";
import { SandboxOverview } from "./SandboxOverview";

export default function OverviewPage() {
  return featureEnabled("sandbox") ? <SandboxOverview /> : <HostOverview />;
}
