import type { HostTailnetState } from "../../../shared/contracts/tailnet";
import type { CheckRowStatus } from "../shell";
import { ACCOUNT_STEP_LABELS as L } from "./labels";

export interface NetworkRow {
  status: CheckRowStatus;
  subtitle: string;
}

/** The host's Tesseract Network node as a check row; null while its state is unknown. */
export function networkRow(tailnet: HostTailnetState | null): NetworkRow | null {
  if (!tailnet) return null;
  switch (tailnet.status) {
    case "running":
      return { status: "ok", subtitle: L.network.running(tailnet.hostname ?? "") };
    case "starting":
      return { status: "running", subtitle: L.network.starting };
    case "off":
      if (tailnet.mode === "auto") return { status: "pending", subtitle: tailnet.tailscaleDetected ? L.tailscaleNote : L.notSignedIn };
      return { status: "pending", subtitle: L.network.off };
    default:
      return { status: tailnet.status === "missing" ? "warning" : "error", subtitle: tailnet.error ? `${L.network[tailnet.status]}: ${tailnet.error}` : L.network[tailnet.status] };
  }
}
