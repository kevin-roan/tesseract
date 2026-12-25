export type PreviousChatMap = Readonly<Record<string, string>>;

export function addPreviousChat(map: PreviousChatMap, runId: string, previousRunId: string, limit: number): PreviousChatMap {
  if (!runId || !previousRunId || runId === previousRunId) return map;
  const entries = Object.entries(map).filter(([id]) => id !== runId);
  entries.push([runId, previousRunId]);
  return Object.fromEntries(entries.slice(-limit));
}
