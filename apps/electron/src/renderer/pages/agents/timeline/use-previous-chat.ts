import type { AgentRun } from "@tesseract/protocol";
import { useMemo } from "react";
import { useApiQuery } from "../../../app/data";
import { AGENTS_QUERY_KEYS, MISSING_HISTORY_STALE_MS } from "../../../features/agents/constants";
import { usePreviousChats } from "../../../features/agents/previous-chat-store";
import { stripEvents } from "../conversation/feed";
import { useMissingHistory } from "../conversation/use-missing-history";
import { buildTimeline } from "./model";
import { earlierRuns } from "./run-info";

const NO_RUNS: readonly AgentRun[] = [];

export function usePreviousChat(runId: string, runs: readonly AgentRun[] = NO_RUNS, open: boolean) {
  const knownRun = useMemo(() => runs.find((candidate) => candidate.id === runId) ?? null, [runs, runId]);
  const detail = useApiQuery(
    AGENTS_QUERY_KEYS.runDetail(runId),
    (api, signal) => api.getAgentRun(runId, { signal }),
    { enabled: open || !knownRun, staleTime: MISSING_HISTORY_STALE_MS, retry: false },
  );
  const previousRun = useMemo(
    () => (detail.data ? stripEvents(detail.data) : knownRun),
    [detail.data, knownRun],
  );
  const mergedRuns = useMissingHistory(open ? previousRun : null, runs);
  const history = useMemo(
    () => (open && previousRun ? earlierRuns(previousRun, mergedRuns) : NO_RUNS),
    [open, previousRun, mergedRuns],
  );
  const items = useMemo(
    () => (open && previousRun && detail.data ? buildTimeline(previousRun, detail.data.events) : []),
    [open, previousRun, detail.data],
  );
  const nestedPreviousChatId = usePreviousChats((state) => state.byRun[runId] ?? null);
  return {
    previousRun,
    runs: mergedRuns,
    history,
    items,
    nestedPreviousChatId,
    loading: detail.isLoading && !detail.data,
    error: detail.error && !detail.data,
    retry: () => void detail.refetch(),
  };
}
