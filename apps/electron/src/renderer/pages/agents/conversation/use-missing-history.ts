import type { AgentRun } from "@tesseract/protocol";
import { useMemo } from "react";
import { useApiQuery } from "../../../app/data";
import { AGENTS_QUERY_KEYS, MISSING_HISTORY_STALE_MS } from "../../../features/agents/constants";
import { earlierRuns } from "../timeline/run-info";
import { stripEvents } from "./feed";

const NO_RUNS: readonly AgentRun[] = [];

function mergeUniqueRuns(primary: readonly AgentRun[], extras: readonly AgentRun[]): readonly AgentRun[] {
  if (extras.length === 0) return primary;
  const seen = new Set(primary.map((item) => item.id));
  const merged = [...primary];
  for (const item of extras) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }
  return merged.length === primary.length ? primary : merged;
}

function oldestTurn(run: AgentRun | null, runs: readonly AgentRun[]): AgentRun | null {
  if (!run) return null;
  return earlierRuns(run, runs)[0] ?? run;
}

function missingForkRunId(run: AgentRun | null, runs: readonly AgentRun[]): string | null {
  const oldest = oldestTurn(run, runs);
  const target = oldest?.forkedFromRunId ?? null;
  if (!target) return null;
  return runs.some((item) => item.id === target) ? null : target;
}

function needsFullRunLists(run: AgentRun | null, runs: readonly AgentRun[]): boolean {
  const oldest = oldestTurn(run, runs);
  if (!oldest || oldest.forkedFromRunId) return false;
  const targetSession = oldest.forkedFromSessionId ?? oldest.resumedSessionId;
  if (!targetSession) return false;
  return !runs.some((item) => item.id !== oldest.id && item.sessionId === targetSession && item.startedAt < oldest.startedAt);
}

export function useMissingHistory(run: AgentRun | null, runs: readonly AgentRun[] = NO_RUNS): readonly AgentRun[] {
  const forkRunId = useMemo(() => missingForkRunId(run, runs), [run, runs]);
  const forkDetail = useApiQuery(
    AGENTS_QUERY_KEYS.runDetail(forkRunId ?? ""),
    (api, signal) => api.getAgentRun(forkRunId!, { signal }),
    { enabled: forkRunId !== null, staleTime: MISSING_HISTORY_STALE_MS, retry: false },
  );
  const withForkRun = useMemo(
    () => (forkDetail.data ? mergeUniqueRuns(runs, [stripEvents(forkDetail.data)]) : runs),
    [runs, forkDetail.data],
  );
  const needsList = useMemo(() => needsFullRunLists(run, withForkRun), [run, withForkRun]);
  const allRuns = useApiQuery(
    AGENTS_QUERY_KEYS.allRuns,
    (api, signal) => api.listAgentRuns({ all: true }, { signal }),
    { enabled: needsList, staleTime: MISSING_HISTORY_STALE_MS, retry: false },
  );
  const archivedRuns = useApiQuery(
    AGENTS_QUERY_KEYS.allArchived,
    (api, signal) => api.listAgentRuns({ archived: true, all: true }, { signal }),
    { enabled: needsList, staleTime: MISSING_HISTORY_STALE_MS, retry: false },
  );
  return useMemo(() => {
    const extras: AgentRun[] = [];
    if (forkDetail.data) extras.push(stripEvents(forkDetail.data));
    if (allRuns.data) extras.push(...allRuns.data);
    if (archivedRuns.data) extras.push(...archivedRuns.data);
    return mergeUniqueRuns(runs, extras);
  }, [runs, forkDetail.data, allRuns.data, archivedRuns.data]);
}
