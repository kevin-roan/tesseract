import type { TailnetStatus } from "@tesseract/protocol";

import type { DetailItem } from "@/features/settings/types";
import { formatDate, tailnetRows } from "@/features/account/utils/view";

import { NETWORK_COPY, SIGN_IN_PHASE_VIEW } from "./content";

export type SignInPhase = "unavailable" | "signed_out" | "starting" | "needs_login" | "running" | "error";

/** Where "Sign in with Tailscale" stands, from the build, the saved config and the node's status. */
export function signInPhase(available: boolean, configured: boolean, status: TailnetStatus | null): SignInPhase {
  if (!available) return "unavailable";
  if (!configured) return "signed_out";
  switch (status?.state) {
    case "running":
      return "running";
    case "needs_login":
      return "needs_login";
    case "error":
      return "error";
    default:
      return "starting";
  }
}

export function signInView(phase: SignInPhase, status: TailnetStatus | null) {
  const view = SIGN_IN_PHASE_VIEW[phase];
  return phase === "error" && status?.error ? { ...view, message: status.error } : view;
}

export function networkRows(status: TailnetStatus | null): DetailItem[] {
  const rows = tailnetRows(status);
  const login = status?.state === "running" ? status.selfUser?.loginName : null;
  if (login) rows.splice(1, 0, { id: "account", label: NETWORK_COPY.accountLabel, value: login });
  if (status?.state === "running" && status.keyExpiry) {
    rows.push({ id: "expiry", label: NETWORK_COPY.keyExpiryLabel, value: formatDate(status.keyExpiry) });
  }
  return rows;
}
