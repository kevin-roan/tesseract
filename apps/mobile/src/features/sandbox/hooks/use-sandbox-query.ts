import { useQuery, type QueryKey, type UseQueryResult } from "@tanstack/react-query";
import type { TesseractClient } from "@tesseract/client";

import { useScreenFocused } from "@/hooks/use-screen-focused";

import { sandboxKeys } from "../api/query-keys";
import { useSandboxClient } from "./use-sandbox-client";

export type SandboxQueryOptions = {
  enabled?: boolean;
  refetchInterval?: number;
  staleTime?: number;
};

export function useSandboxQuery<T>(
  key: (sandboxId: string) => QueryKey,
  fetcher: (client: TesseractClient, signal: AbortSignal) => Promise<T>,
  options: SandboxQueryOptions & {
    initialData?: (sandboxId: string) => T | undefined;
    /** Like `refetchInterval`, for as long as what was read last asks for it. */
    pollWhile?: { intervalMs: number; when: (data: T) => boolean };
  } = {},
): UseQueryResult<T, Error> {
  const { sandbox, client } = useSandboxClient();
  const focused = useScreenFocused();
  const { pollWhile } = options;
  const enabled = client !== null && (options.enabled ?? true);

  return useQuery({
    queryKey: sandbox ? key(sandbox.id) : sandboxKeys.root,
    queryFn: ({ signal }) => {
      if (!client) throw new Error("No computer is added.");
      return fetcher(client, signal);
    },
    enabled,
    initialData: sandbox && options.initialData ? () => options.initialData?.(sandbox.id) : undefined,
    subscribed: focused,
    refetchInterval: pollWhile
      ? ({ state }) => (focused && state.data !== undefined && pollWhile.when(state.data) ? pollWhile.intervalMs : false)
      : focused && options.refetchInterval
        ? options.refetchInterval
        : false,
    ...(options.staleTime === undefined ? {} : { staleTime: options.staleTime }),
  });
}
