import { chatForks, type AgentRun, type ClaudeSession } from "@tesseract/protocol";

import { FORKED_FROM_COPY } from "./content";
import { chatTitleLookup, type ChatRef } from "./titles";

/** The chat a fork was copied from; both are null when it is not listed. */
export type ForkOrigin = { title: string | null; runId: string | null };
export type ForkOriginLookup = (chat: ChatRef) => ForkOrigin | null;

export function forkOriginLookup(sessions: readonly ClaudeSession[] = [], runs: readonly AgentRun[] = []): ForkOriginLookup {
  const { byRun, bySession } = chatForks(runs);
  const titleOf = chatTitleLookup(sessions, runs);
  const newest = new Map<string, AgentRun>();
  for (const run of runs) {
    if (!run.sessionId) continue;
    const known = newest.get(run.sessionId);
    if (!known || known.startedAt < run.startedAt) newest.set(run.sessionId, run);
  }
  return ({ agentRunId, sessionId }) => {
    const source = (agentRunId ? byRun.get(agentRunId) : undefined) ?? (sessionId ? bySession.get(sessionId) : undefined);
    if (!source) return null;
    return { title: titleOf({ agentRunId: null, sessionId: source }), runId: newest.get(source)?.id ?? null };
  };
}

export const forkText = ({ title }: ForkOrigin): string => (title ? FORKED_FROM_COPY.full(title) : FORKED_FROM_COPY.fullUnknown);
