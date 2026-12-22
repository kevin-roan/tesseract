import { useEffect, useMemo } from "react";

import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { getHostClient } from "../api/client";
import { selectHost, selectHostToken, useHostStore } from "../store/host-store";

/** The host shell paired with `pinnedId`, the active computer by default. */
export function useHostClient(pinnedId?: string) {
  const activeId = useSandboxStore((state) => state.activeId);
  const sandboxId = pinnedId ?? activeId;
  const host = useHostStore((state) => selectHost(state, sandboxId));
  const token = useHostStore((state) => selectHostToken(state, sandboxId));
  const hydrated = useHostStore((state) => state.hydrated);
  const hydrate = useHostStore((state) => state.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const client = useMemo(() => (host && token ? getHostClient(host.baseUrl, token) : null), [host, token]);

  return { host, hydrated, client, missingToken: hydrated && host !== null && token === null };
}
