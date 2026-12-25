import type { BrainContext, BrainContextDetail } from "@tesseract/protocol";
import { useMemo } from "react";
import { useApiQuery } from "../../../app/data";
import { BRAIN_LIST_RETRIES, BRAIN_QUERY_KEYS } from "../constants";
import { isNotFound } from "../model";

export interface BrainContextsQuery {
  contexts: BrainContext[] | null;
  /** `contexts` is current: what is not in it does not exist. */
  settled: boolean;
  error: Error | null;
  /** The controller is older than the Brain. */
  outdated: boolean;
  refresh(): void;
}

export function useBrainContexts(enabled = true): BrainContextsQuery {
  const query = useApiQuery(BRAIN_QUERY_KEYS.list, (client, signal) => client.listBrainContexts(undefined, { signal }), {
    enabled,
    retry: (count, error) => count < BRAIN_LIST_RETRIES && !isNotFound(error),
  });
  const { refetch } = query;
  return useMemo(
    () => ({
      contexts: query.data ?? null,
      settled: query.data !== undefined && !query.isFetching,
      error: query.error,
      outdated: isNotFound(query.error),
      refresh: () => void refetch(),
    }),
    [query.data, query.isFetching, query.error, refetch],
  );
}

export function useBrainContext(id: string | null): { context: BrainContextDetail | null; error: Error | null; refresh(): void } {
  const query = useApiQuery(BRAIN_QUERY_KEYS.context(id ?? ""), (client, signal) => client.getBrainContext(id!, { signal }), { enabled: id !== null });
  const { refetch } = query;
  return useMemo(() => ({ context: query.data ?? null, error: query.error, refresh: () => void refetch() }), [query.data, query.error, refetch]);
}
