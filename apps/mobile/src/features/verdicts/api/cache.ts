import type { QueryClient } from "@tanstack/react-query";
import type { ServerEventOf, Verdict } from "@tesseract/protocol";

import { removeByIds, upsertById } from "@/features/sandbox/utils/collections";

import { verdictKeys } from "./query-keys";

export type VerdictEvent = ServerEventOf<"verdict.updated" | "verdict.deleted">;

export function storeVerdict(queryClient: QueryClient, sandboxId: string, verdict: Verdict): void {
  queryClient.setQueryData<Verdict[]>(verdictKeys.list(sandboxId), (list) => (list ? upsertById(list, verdict) : list));
  queryClient.setQueryData<Verdict>(verdictKeys.detail(sandboxId, verdict.id), verdict);
}

export function removeVerdict(queryClient: QueryClient, sandboxId: string, verdictId: string): void {
  queryClient.setQueryData<Verdict[]>(verdictKeys.list(sandboxId), (list) => (list ? removeByIds(list, [verdictId]) : list));
  queryClient.removeQueries({ queryKey: verdictKeys.detail(sandboxId, verdictId), exact: true });
}

export function cachedVerdict(queryClient: QueryClient, sandboxId: string, verdictId: string): Verdict | undefined {
  return (
    queryClient.getQueryData<Verdict>(verdictKeys.detail(sandboxId, verdictId)) ??
    queryClient.getQueryData<Verdict[]>(verdictKeys.list(sandboxId))?.find((verdict) => verdict.id === verdictId)
  );
}

export function applyVerdictEvent(queryClient: QueryClient, sandboxId: string, event: VerdictEvent): void {
  switch (event.type) {
    case "verdict.updated":
      return storeVerdict(queryClient, sandboxId, event.verdict);
    case "verdict.deleted":
      return removeVerdict(queryClient, sandboxId, event.id);
  }
}
