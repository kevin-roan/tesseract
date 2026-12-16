import type { AgentRun } from "@tesseract/protocol";

export interface SeenRuns {
  since: number;
  ids: readonly string[];
}

export function isUnseenFinish(run: Pick<AgentRun, "id" | "state" | "endedAt">, seen: SeenRuns): boolean {
  if (run.state !== "succeeded" && run.state !== "failed") return false;
  const ended = run.endedAt ? Date.parse(run.endedAt) : Number.NaN;
  if (Number.isNaN(ended) || !seen.since || ended < seen.since) return false;
  return !seen.ids.includes(run.id);
}

export function addSeen(ids: readonly string[], id: string, limit: number): readonly string[] {
  if (ids.includes(id)) return ids;
  return [...ids, id].slice(-limit);
}
