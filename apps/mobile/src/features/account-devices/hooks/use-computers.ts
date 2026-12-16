import { useCallback, useEffect, useMemo } from "react";

import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";
import { isTailscaleConfig, useTailnetConfig } from "@/features/tailnet";

import { connectComputer } from "../services/claim";
import { useClaimsStore } from "../store/claims-store";
import type { Computer } from "../utils/computers";
import { computerRows } from "../utils/view";
import { useAccountComputers } from "./use-account-computers";
import { useTailnetComputers } from "./use-tailnet-computers";

/**
 * The user's sandboxes and computers with their claim state on this phone. Signed in with Tailscale they come from the
 * tailnet; with a self-hosted Tesseract account, from the account service.
 */
export function useComputers() {
  const { config } = useTailnetConfig();
  const tailscale = isTailscaleConfig(config);
  const tailnetSource = useTailnetComputers(tailscale);
  const accountSource = useAccountComputers(!tailscale);
  const source = tailscale ? tailnetSource : accountSource;
  const { ownerId, credentials } = source;

  const claims = useClaimsStore((state) => state.claims);
  const attempts = useClaimsStore((state) => state.attempts);
  const claimsHydrated = useClaimsStore((state) => state.hydrated);
  const hydrateClaims = useClaimsStore((state) => state.hydrate);
  const sandboxes = useSandboxStore((state) => state.sandboxes);

  useEffect(() => {
    void hydrateClaims();
  }, [hydrateClaims]);

  const rows = useMemo(
    () => computerRows(source.computers, { accountId: ownerId, claims, attempts, sandboxes }),
    [source.computers, ownerId, claims, attempts, sandboxes],
  );

  const connect = useCallback(
    (computer: Computer, options?: { activate?: boolean }) => {
      if (!ownerId || !credentials) return Promise.resolve(null);
      return connectComputer(computer, { ownerId, credentials, activate: options?.activate });
    },
    [ownerId, credentials],
  );

  return {
    signedIn: source.active,
    mode: tailscale ? ("tailnet" as const) : ("account" as const),
    ownerId,
    running: source.running,
    claimsHydrated,
    computers: source.computers,
    rows,
    connect,
    loading: source.loading,
    searching: source.active && (!source.running || source.loading || source.computers.length === 0),
    error: source.error,
    refresh: source.refresh,
  };
}
