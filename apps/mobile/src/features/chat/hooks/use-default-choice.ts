import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { fetchProviderSettings } from "@/features/sandbox/api/providers";
import { sandboxKeys } from "@/features/sandbox/api/query-keys";
import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";

import { DEFAULT_AGENT } from "../utils/agents";
import { selectionChoice, type RunChoice } from "../utils/providers";

/** Looks up what a chat started without a composer runs with; empty leaves the choice to the computer. */
export function useDefaultChoice(): () => Promise<RunChoice> {
  const { sandbox, client } = useSandboxClient();
  const queryClient = useQueryClient();
  return useCallback(async () => {
    if (!sandbox || !client) return {};
    try {
      const settings = await queryClient.fetchQuery({
        queryKey: sandboxKeys.providers(sandbox.id),
        queryFn: ({ signal }) => fetchProviderSettings(client, signal),
      });
      return settings ? (selectionChoice(settings) ?? {}) : { agent: DEFAULT_AGENT };
    } catch {
      return {};
    }
  }, [sandbox, client, queryClient]);
}
