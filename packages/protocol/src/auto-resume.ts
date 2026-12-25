import type { AgentRun } from "./schemas/agent";

type ChatTurn = Pick<AgentRun, "id" | "sessionId" | "resumedSessionId" | "startedAt">;
type LimitedRun = ChatTurn & Pick<AgentRun, "limitResetsAt" | "autoResumeAt">;

/** `waiting`: continues by itself at `at`. `limited`: the limit resets at `at`, nothing is planned. `reset`: the limit is over. */
export type LimitWait = { kind: "waiting" | "limited"; at: string } | { kind: "reset" };

/** The newest turn that went on from `run`; null while `run` is the chat's last one. */
export function nextTurn<T extends ChatTurn>(run: ChatTurn, runs: readonly T[]): T | null {
  if (!run.sessionId) return null;
  let next: T | null = null;
  for (const other of runs) {
    if (other.id === run.id || other.resumedSessionId !== run.sessionId || other.startedAt <= run.startedAt) continue;
    if (!next || other.startedAt > next.startedAt) next = other;
  }
  return next;
}

/** Where a chat that ended on a usage limit stands; null for any other run and once the chat has moved on. `now` is in milliseconds. */
export function limitWait(run: LimitedRun, runs: readonly ChatTurn[], now: number): LimitWait | null {
  if (!run.limitResetsAt || nextTurn(run, runs)) return null;
  if (run.autoResumeAt) return { kind: "waiting", at: run.autoResumeAt };
  return Date.parse(run.limitResetsAt) > now ? { kind: "limited", at: run.limitResetsAt } : { kind: "reset" };
}
