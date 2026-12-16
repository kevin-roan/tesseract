import { useEffect, useMemo } from "react";
import { useQueries } from "@tanstack/react-query";

import { useHostStore } from "@/features/host-shell/store/host-store";
import { getSandboxClient } from "@/features/sandbox/api/client";
import { sandboxKeys } from "@/features/sandbox/api/query-keys";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { localSandboxLinks } from "../utils/runtime-mode";

const HEALTH_STALE_MS = 5 * 60_000;

/** Links each sandbox to the host workspace on the same computer (its `localSandbox`), so both show as one machine. */
export function useMachineLinks(): void {
  const sandboxes = useSandboxStore((state) => state.sandboxes);
  const tokens = useSandboxStore((state) => state.tokens);
  const hydrateHosts = useHostStore((state) => state.hydrate);

  const healths = useQueries({
    queries: sandboxes.map((sandbox) => ({
      queryKey: [...sandboxKeys.health(sandbox.id), sandbox.baseUrl],
      queryFn: ({ signal }: { signal: AbortSignal }) => getSandboxClient(sandbox, tokens[sandbox.id] ?? "").health({ signal }),
      staleTime: HEALTH_STALE_MS,
      retry: false,
    })),
    combine: (results) => results.map(({ data }) => data ?? null),
  });

  const links = useMemo(
    () => localSandboxLinks(sandboxes.map(({ id, machineKey }, index) => ({ id, machineKey, health: healths[index] ?? null }))),
    [sandboxes, healths],
  );

  useEffect(() => {
    if (links.length === 0) return;
    void hydrateHosts().then(() => {
      const hosts = useHostStore.getState();
      for (const [sandboxId, hostId] of links) hosts.linkWorkspace(sandboxId, hostId);
    });
  }, [links, hydrateHosts]);
}
