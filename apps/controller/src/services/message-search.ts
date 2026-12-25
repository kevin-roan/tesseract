import type { AgentRun, AgentRunSearch } from "@tesseract/protocol";
import type { Repositories } from "../db/repositories";

const EXCERPT = { before: 40, length: 200 } as const;

export const searchTerms = (query: string): string[] => [...new Set(query.trim().toLowerCase().split(/\s+/).filter(Boolean))];

/** One line of `text` around the first of `terms` it contains. */
export function excerptAround(text: string, terms: readonly string[]): string {
  const line = text.replace(/\s+/g, " ").trim();
  const lower = line.toLowerCase();
  const hits = terms.map((term) => lower.indexOf(term)).filter((index) => index !== -1);
  const hit = hits.length > 0 ? Math.min(...hits) : 0;
  let start = 0;
  if (hit > EXCERPT.before) {
    const space = line.indexOf(" ", hit - EXCERPT.before);
    start = space !== -1 && space < hit ? space + 1 : hit;
  }
  const end = Math.min(line.length, start + EXCERPT.length);
  return `${start > 0 ? "…" : ""}${line.slice(start, end)}${end < line.length ? "…" : ""}`;
}

/** Chats with a prompt or reply that contains every word of `query`, the newest matching message first. */
export function searchMessages(repos: Repositories, query: string, limit: number, current: (run: AgentRun) => AgentRun): AgentRunSearch {
  const terms = searchTerms(query);
  const matches = new Map<string, AgentRunSearch["matches"][number]>();
  const seen = new Set<string>();
  for (const hit of repos.agentMessagesWith(terms)) {
    const chat = hit.sessionId ?? hit.runId;
    if (seen.has(chat)) continue;
    seen.add(chat);
    const run = (hit.sessionId ? repos.chatRun(hit.sessionId) : null) ?? repos.agentRuns.get(hit.runId);
    if (!run || run.archivedAt || matches.has(run.id)) continue;
    matches.set(run.id, { run: current(run), excerpt: excerptAround(hit.text, terms) });
    if (matches.size >= limit) break;
  }
  return { matches: [...matches.values()] };
}
