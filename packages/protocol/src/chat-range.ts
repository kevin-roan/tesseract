import { LIMITS } from "./constants";

/** Chat lists show recently created chats by default; `all` asks for the whole history. */
export const CHAT_RANGES = ["recent", "all"] as const;
export type ChatRange = (typeof CHAT_RANGES)[number];

const DAY_MS = 86_400_000;

export function isRecentChat(createdAt: string, now: number): boolean {
  const created = Date.parse(createdAt);
  return Number.isNaN(created) || created >= now - LIMITS.recentChatDays * DAY_MS;
}

type ChatRun = { id: string; sessionId: string | null; resumedSessionId?: string | null; startedAt: string };

/** When each run's chat began: replies resume a session as new runs, so they share their first run's start. */
export function chatOrigins(runs: readonly ChatRun[]): { byRun: Map<string, string>; bySession: Map<string, string> } {
  const byRun = new Map<string, string>();
  const bySession = new Map<string, string>();
  for (const run of [...runs].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    const origin =
      (run.resumedSessionId ? bySession.get(run.resumedSessionId) : undefined) ??
      (run.sessionId ? bySession.get(run.sessionId) : undefined) ??
      run.startedAt;
    byRun.set(run.id, origin);
    if (run.sessionId) bySession.set(run.sessionId, origin);
  }
  return { byRun, bySession };
}

/** The runs of chats created recently, plus every run of an older chat that works, needs the user, or that `keep` matches. */
export function recentChatRuns<T extends ChatRun & { state: string; needsMe?: boolean }>(
  runs: readonly T[],
  now: number,
  keep: (run: T) => boolean = () => false,
): T[] {
  const { byRun } = chatOrigins(runs);
  const origin = (run: T) => byRun.get(run.id) ?? run.startedAt;
  const kept = new Set(runs.filter((run) => run.state === "running" || run.needsMe || keep(run)).map(origin));
  return runs.filter((run) => kept.has(origin(run)) || isRecentChat(origin(run), now));
}
