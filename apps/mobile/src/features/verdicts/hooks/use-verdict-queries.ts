import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useSandboxQuery } from "@/features/sandbox/hooks/use-sandbox-query";

import { cachedVerdict } from "../api/cache";
import { verdictKeys } from "../api/query-keys";
import { activeVerdicts, sortVerdicts } from "../utils/progress";

export const useVerdicts = (enabled = true) =>
  useSandboxQuery(
    (sandboxId) => verdictKeys.list(sandboxId),
    (client, signal) => client.listVerdicts(undefined, { signal }),
    { enabled },
  );

export function useVerdict(verdictId: string) {
  const queryClient = useQueryClient();
  return useSandboxQuery(
    (sandboxId) => verdictKeys.detail(sandboxId, verdictId),
    (client, signal) => client.getVerdict(verdictId, { signal }),
    { enabled: verdictId.length > 0, initialData: (sandboxId) => cachedVerdict(queryClient, sandboxId, verdictId) },
  );
}

/** Every verdict, active ones first, and the active ones alone. */
export function useVerdictLists(enabled = true) {
  const query = useVerdicts(enabled);
  const { data } = query;
  const all = useMemo(() => sortVerdicts(data ?? []), [data]);
  const active = useMemo(() => activeVerdicts(data ?? []), [data]);
  return { query, all, active };
}
