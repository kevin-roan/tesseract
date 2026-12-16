import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "../../../components/FormDialog";
import { ipc } from "../../../lib/ipc";
import { SANDBOX_TAILNET_KEY, SANDBOX_TAILNET_POLL_MS } from "../constants";
import { SANDBOX_TAILNET_LABELS as L } from "../labels";
import { sandboxTailnetPolling, sandboxTailnetView } from "../model";

/** The sandbox's Tailscale sidecar login (ADR 0017): status and "Approve sandbox". */
export function useSandboxTailnet() {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => ipc.sandbox.on("tailnet", (state) => queryClient.setQueryData(SANDBOX_TAILNET_KEY, state)), [queryClient]);
  const query = useQuery({
    queryKey: SANDBOX_TAILNET_KEY,
    queryFn: () => ipc.sandbox.tailnet(),
    retry: false,
    refetchInterval: (current) => (sandboxTailnetPolling(current.state.data ?? null) ? SANDBOX_TAILNET_POLL_MS : false),
  });
  const approve = useCallback(() => {
    setBusy(true);
    setError(null);
    void ipc.sandbox
      .approveTailnet()
      .then((state) => queryClient.setQueryData(SANDBOX_TAILNET_KEY, state))
      .catch((failure: unknown) => setError(L.failed(errorMessage(failure))))
      .finally(() => setBusy(false));
  }, [queryClient]);
  const view = sandboxTailnetView(query.data ?? null);
  return { view, busy, error, approve };
}
