import { useEffect } from "react";

import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { useClaimsStore } from "../store/claims-store";
import { autoConnectTarget } from "../utils/computers";
import { useComputers } from "./use-computers";

/** After sign-in, connects the owner's first online computer (a sandbox when there is one) once, while on the network. */
export function useAutoConnect(): void {
  const { ownerId, running, claimsHydrated, computers, connect } = useComputers();
  const autoConnectedFor = useClaimsStore((state) => state.autoConnectedFor);
  const hasClaims = useClaimsStore((state) => state.claims.some((claim) => claim.accountId === ownerId));
  const sandboxesHydrated = useSandboxStore((state) => state.hydrated);

  useEffect(() => {
    if (!ownerId || !running || !claimsHydrated || !sandboxesHydrated || autoConnectedFor === ownerId) return;
    const { markAutoConnected } = useClaimsStore.getState();
    if (hasClaims) {
      markAutoConnected(ownerId);
      return;
    }
    const target = autoConnectTarget(computers);
    if (!target) return;
    markAutoConnected(ownerId);
    const activate = useSandboxStore.getState().sandboxes.length === 0;
    void connect(target, { activate });
  }, [ownerId, running, claimsHydrated, sandboxesHydrated, autoConnectedFor, hasClaims, computers, connect]);
}
