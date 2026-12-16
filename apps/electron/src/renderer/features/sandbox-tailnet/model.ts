import type { SandboxTailnetState } from "../../../shared/contracts/sandbox";
import { SANDBOX_TAILNET_LABELS as L } from "./labels";

export type SandboxTailnetTone = "ok" | "warning" | "error" | "pending" | "running";

export interface SandboxTailnetView {
  tone: SandboxTailnetTone;
  subtitle: string;
  approve: boolean;
}

/** The sidecar's Tailscale login as a status row; null when the sandbox doesn't use the tailscale mode. */
export function sandboxTailnetView(state: SandboxTailnetState | null): SandboxTailnetView | null {
  if (!state) return null;
  switch (state.status) {
    case "off":
      return null;
    case "running":
      return { tone: "ok", subtitle: L.running(state.dnsName ?? "", state.user?.loginName ?? null), approve: false };
    case "needs_login":
      return { tone: "pending", subtitle: L.status.needs_login, approve: Boolean(state.authUrl) };
    case "needs_approval":
      return { tone: "warning", subtitle: L.status.needs_approval, approve: false };
    case "starting":
      return { tone: "running", subtitle: L.status.starting, approve: false };
    case "error":
      return { tone: "error", subtitle: state.error ?? L.status.error, approve: false };
  }
}

export function sandboxTailnetPolling(state: SandboxTailnetState | null): boolean {
  return state?.status === "starting" || state?.status === "needs_login" || state?.status === "needs_approval";
}
