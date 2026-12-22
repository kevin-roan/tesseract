import { useQuery } from "@tanstack/react-query";

import { useHostClient } from "@/features/host-shell/hooks/use-host-client";
import { HOST_UNPAIRED } from "@/features/host-shell/utils/content";

import { desktopKeys } from "../api/query-keys";

/** `GET /v1/desktop` on the paired host; `pollMs` keeps the list fresh while a screen shows it, `sandboxId` pins the computer. */
export function useDesktopStatus(enabled = true, pollMs?: number, sandboxId?: string) {
  const { host, hydrated, client } = useHostClient(sandboxId);
  const key = host ? desktopKeys.status(host) : desktopKeys.root;

  const status = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => {
      if (!client) throw new Error(HOST_UNPAIRED);
      return client.desktopStatus({ signal });
    },
    enabled: enabled && client !== null,
    refetchInterval: pollMs,
  });

  return { status, host, hydrated, client };
}
