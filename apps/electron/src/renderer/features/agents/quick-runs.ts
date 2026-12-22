import type { AgentRun } from "@tesseract/protocol";

export function addQuickRun(ids: readonly string[], id: string, limit: number): string[] {
  return [id, ...ids.filter((known) => known !== id)].slice(0, limit);
}

export interface QuickRun {
  /** The run sent from the quick chat, the key to settle it by. */
  id: string;
  /** Its conversation's newest run, once it was continued elsewhere. */
  latest: AgentRun;
}

/** Runs sent from the quick chat, newest first. Archived and deleted ones drop out. */
export function quickRuns(ids: readonly string[], runs: readonly AgentRun[]): QuickRun[] {
  const byId = new Map(runs.map((run) => [run.id, run]));
  return ids.flatMap((id) => {
    const sent = byId.get(id);
    if (!sent) return [];
    const latest = runs.reduce((best, run) => (sent.sessionId && run.sessionId === sent.sessionId && run.startedAt > best.startedAt ? run : best), sent);
    return [{ id, latest }];
  });
}
