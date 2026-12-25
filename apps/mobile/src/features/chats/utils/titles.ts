import type { AgentRun, ClaudeSession } from "@tesseract/protocol";

const TITLE_LIMIT = 120;

export function promptTitle(prompt: string): string {
  const line = prompt.split("\n").map((part) => part.replace(/^\s*(#+|[-*>]|\d+[.)])\s+/, "").trim()).find(Boolean) ?? "";
  return line.length > TITLE_LIMIT ? `${line.slice(0, TITLE_LIMIT - 1).trimEnd()}…` : line;
}

export type ChatRef = { agentRunId: string | null; sessionId: string | null };

/** Finds the title the chat list shows for a run or session; null when neither is known. */
export function chatTitleLookup(sessions: readonly ClaudeSession[] = [], runs: readonly AgentRun[] = []): (ref: ChatRef) => string | null {
  const bySession = new Map<string, string>();
  const byRun = new Map<string, string>();
  const titled = new Set<string>();
  const oldestFirst = [...runs].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  for (const run of oldestFirst) {
    const chat = run.resumedSessionId ?? run.sessionId;
    const title = run.title?.trim() || (chat ? bySession.get(chat) : undefined) || promptTitle(run.prompt);
    if (!title) continue;
    byRun.set(run.id, title);
    if (!run.sessionId) continue;
    bySession.set(run.sessionId, title);
    if (run.title?.trim()) titled.add(run.sessionId);
  }
  for (const session of sessions) {
    const title = session.title?.trim();
    if (!title || titled.has(session.sessionId)) continue;
    bySession.set(session.sessionId, title);
    if (session.agentRunId) byRun.set(session.agentRunId, title);
  }
  return ({ agentRunId, sessionId }) =>
    (sessionId ? bySession.get(sessionId) : undefined) ?? (agentRunId ? byRun.get(agentRunId) : undefined) ?? null;
}
