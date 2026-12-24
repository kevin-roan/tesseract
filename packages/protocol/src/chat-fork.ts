import type { AgentKind, AgentRun } from "./schemas/agent";

/** `turn`: from any reply of the chat. `chat`: only the whole chat, i.e. from its newest reply. */
export type ForkSupport = "turn" | "chat";

const FORK_SUPPORT: Partial<Record<AgentKind, ForkSupport>> = { claude: "turn", opencode: "chat" };

export const forkSupport = (agent: AgentKind): ForkSupport | null => FORK_SUPPORT[agent] ?? null;

type ForkableRun = Pick<AgentRun, "id" | "agent" | "state" | "sessionId" | "startedAt" | "forkedFromSessionId">;

/** Whether a new chat can be forked after `run`'s reply; `runs` are the known runs, to tell the newest turn of a chat. */
export function canForkRun(run: ForkableRun, runs: readonly ForkableRun[]): boolean {
  const support = forkSupport(run.agent);
  if (!support || !run.sessionId || run.state === "running" || run.forkedFromSessionId === undefined) return false;
  return support === "turn" || !runs.some((other) => other.id !== run.id && other.sessionId === run.sessionId && other.startedAt > run.startedAt);
}
