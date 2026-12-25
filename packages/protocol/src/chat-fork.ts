import type { AgentKind, AgentRun } from "./schemas/agent";

/** `turn`: from any reply of the chat. `chat`: only the whole chat, i.e. from its newest reply. */
export type ForkSupport = "turn" | "chat";

const FORK_SUPPORT: Partial<Record<AgentKind, ForkSupport>> = {
  claude: "turn",
  opencode: "chat",
  codex: "chat",
  antigravity: "chat",
  cursor: "chat",
};

export const forkSupport = (agent: AgentKind): ForkSupport | null => FORK_SUPPORT[agent] ?? null;

type ForkableRun = Pick<AgentRun, "id" | "agent" | "state" | "sessionId" | "startedAt" | "forkedFromSessionId">;

/** Whether a new chat can be forked after `run`'s reply; `runs` are the known runs, to tell the newest turn of a chat. */
export function canForkRun(run: ForkableRun, runs: readonly ForkableRun[]): boolean {
  const support = forkSupport(run.agent);
  if (!support || !run.sessionId || run.state === "running" || run.forkedFromSessionId === undefined) return false;
  return support === "turn" || !runs.some((other) => other.id !== run.id && other.sessionId === run.sessionId && other.startedAt > run.startedAt);
}

type ChatTurn = Pick<AgentRun, "id" | "sessionId" | "resumedSessionId" | "startedAt" | "forkedFromSessionId">;

/**
 * The session each forked chat was copied from, by run and by session. Only a fork's first run names it, so its replies
 * take it over, also when one moved the chat to a new session id.
 */
export function chatForks(runs: readonly ChatTurn[]): { byRun: Map<string, string>; bySession: Map<string, string> } {
  const byRun = new Map<string, string>();
  const bySession = new Map<string, string>();
  for (const run of [...runs].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    const source =
      run.forkedFromSessionId ??
      (run.resumedSessionId ? bySession.get(run.resumedSessionId) : undefined) ??
      (run.sessionId ? bySession.get(run.sessionId) : undefined);
    if (!source) continue;
    byRun.set(run.id, source);
    if (run.sessionId) bySession.set(run.sessionId, source);
  }
  return { byRun, bySession };
}
