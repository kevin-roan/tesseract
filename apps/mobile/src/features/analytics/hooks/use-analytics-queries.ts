import { keepPreviousData, useQuery, type QueryKey } from "@tanstack/react-query";
import type { TesseractClient } from "@tesseract/client";
import { LIMITS } from "@tesseract/protocol";
import { useIsFocused } from "expo-router";

import { sandboxKeys } from "@/features/sandbox/api/query-keys";
import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";

import { analyticsKeys } from "../api/query-keys";

function useAnalyticsQuery<T>(
  key: (sandboxId: string) => QueryKey,
  fetcher: (client: TesseractClient, signal: AbortSignal) => Promise<T>,
  enabled = true,
) {
  const { sandbox, client } = useSandboxClient();
  const focused = useIsFocused();

  return useQuery({
    queryKey: sandbox ? key(sandbox.id) : sandboxKeys.root,
    queryFn: ({ signal }) => {
      if (!client) throw new Error("No computer is added.");
      return fetcher(client, signal);
    },
    enabled: client !== null && enabled,
    subscribed: focused,
    placeholderData: keepPreviousData,
  });
}

export const useUsageReport = (days: number | null) =>
  useAnalyticsQuery(
    (sandboxId) => analyticsKeys.usage(sandboxId, days ?? 0),
    (client, signal) => client.usage({ days: days ?? 1 }, { signal }),
    days !== null,
  );

export const useClaudeSessions = (projectId: string | null = null) =>
  useAnalyticsQuery(
    (sandboxId) => analyticsKeys.sessions(sandboxId, projectId),
    (client, signal) =>
      client.sessions(
        projectId ? { limit: LIMITS.maxSessionsList, projectId } : { limit: LIMITS.maxSessionsList },
        { signal },
      ),
  );

const LIMITS_REFRESH_MS = 60_000;

export const useClaudeLimits = () => {
  const { sandbox, client } = useSandboxClient();
  const focused = useIsFocused();
  return useQuery({
    queryKey: sandbox ? analyticsKeys.limits(sandbox.id) : sandboxKeys.root,
    queryFn: ({ signal }) => {
      if (!client) throw new Error("No computer is added.");
      return client.claudeLimits({ signal });
    },
    enabled: client !== null,
    subscribed: focused,
    refetchInterval: focused ? LIMITS_REFRESH_MS : false,
  });
};
