import type { Verdict } from "@tesseract/protocol";
import { useMemo } from "react";
import { useApiQuery } from "../../../app/data";
import { VERDICTS_QUERY_KEYS } from "../constants";
import { activeVerdictCount } from "../model";

export interface VerdictsQuery {
  verdicts: Verdict[] | null;
  error: Error | null;
  loading: boolean;
  refresh(): void;
}

export function useVerdicts(): VerdictsQuery {
  const query = useApiQuery(VERDICTS_QUERY_KEYS.list, (client, signal) => client.listVerdicts(undefined, { signal }), { retry: 1 });
  const { refetch } = query;
  return useMemo(
    () => ({ verdicts: query.data ?? null, error: query.error, loading: query.isPending, refresh: () => void refetch() }),
    [query.data, query.error, query.isPending, refetch],
  );
}

export function useVerdict(id: string | null): Verdict | null {
  const { verdicts } = useVerdicts();
  return id ? (verdicts?.find((verdict) => verdict.id === id) ?? null) : null;
}

export function useActiveVerdictCount(): number | null {
  const count = activeVerdictCount(useVerdicts().verdicts);
  return count > 0 ? count : null;
}
