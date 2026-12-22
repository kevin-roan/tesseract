import type { AgentRun } from "./schemas/agent";
import type { IslandQuestion } from "./schemas/island";

/** What fits the Dynamic Island and the 4 KB of an ActivityKit payload. */
export const ISLAND_LIMITS = { reply: 140, question: 140, options: 4, option: 40 } as const;

/** Cuts by code point: half an emoji would make the JSON unreadable on the phone. */
export function truncateText(text: string, max: number): string {
  if (text.length <= max) return text;
  const chars = Array.from(text);
  return chars.length > max ? `${chars.slice(0, max - 1).join("").trimEnd()}…` : text;
}

/** The agent's latest message as one plain line; null when it says nothing. */
export function islandReply(text: string | null | undefined): string | null {
  const line = (text ?? "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return line ? truncateText(line, ISLAND_LIMITS.reply) : null;
}

/** The pending question when one tap can answer it: a single, single-choice question with a few short options. */
export function islandQuestion(pending: AgentRun["pendingQuestion"]): IslandQuestion | null {
  const [item, ...rest] = pending?.questions ?? [];
  if (!pending || !item || rest.length > 0 || item.multiSelect) return null;
  const options = item.options.map((option) => option.label);
  if (options.length === 0 || options.length > ISLAND_LIMITS.options) return null;
  if (options.some((label) => label.length > ISLAND_LIMITS.option)) return null;
  return { id: pending.id, text: truncateText(item.question.replace(/\s+/g, " ").trim(), ISLAND_LIMITS.question), options };
}
