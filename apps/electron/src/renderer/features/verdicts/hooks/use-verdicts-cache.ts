import { useQueryClient } from "@tanstack/react-query";
import type { Verdict } from "@tesseract/protocol";
import { useMemo } from "react";
import { DATA_KEYS, useApiClient } from "../../../app/data";
import { VERDICTS_QUERY_KEYS } from "../constants";
import { removeVerdict, upsertVerdict } from "../model";

export interface VerdictsCache {
  upsert(verdict: Verdict): void;
  remove(id: string): void;
  refresh(): void;
}

export function useVerdictsCache(): VerdictsCache {
  const queryClient = useQueryClient();
  const baseUrl = useApiClient()?.baseUrl ?? "none";
  return useMemo(() => {
    const key = DATA_KEYS.api(baseUrl, ...VERDICTS_QUERY_KEYS.list);
    return {
      upsert: (verdict) => queryClient.setQueryData<Verdict[]>(key, (current) => (current === undefined ? current : upsertVerdict(current, verdict))),
      remove: (id) => queryClient.setQueryData<Verdict[]>(key, (current) => (current === undefined ? current : removeVerdict(current, id))),
      refresh: () => void queryClient.invalidateQueries({ queryKey: key }),
    };
  }, [queryClient, baseUrl]);
}
