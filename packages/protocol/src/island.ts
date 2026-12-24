import type { AgentRun, AgentRunEvent } from "./schemas/agent";
import type { IslandQuestion, IslandRun } from "./schemas/island";

/** What fits the Dynamic Island and the 4 KB of an ActivityKit payload. */
export const ISLAND_LIMITS = { reply: 140, question: 140, options: 4, option: 40, step: 60 } as const;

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

const FILE_STEPS: Readonly<Record<string, string>> = { read: "Reading", edit: "Editing", multiedit: "Editing", notebookedit: "Editing", write: "Writing" };
const STEPS: Readonly<Record<string, string>> = {
  bash: "Running a command",
  grep: "Searching the code",
  glob: "Looking for files",
  websearch: "Searching the web",
  webfetch: "Reading a web page",
  todowrite: "Planning",
  task: "Running a subagent",
  agent: "Running a subagent",
};

/** Commands and other tool input stay out of it: the lock screen shows this to anyone. */
function stepLabel(tool: string, summary: string): string {
  const name = tool.toLowerCase();
  const verb = FILE_STEPS[name];
  if (!verb) return STEPS[name] ?? "Using a tool";
  const file = summary.split(/[\\/]/).pop()?.trim() ?? "";
  // A cut summary has lost the end of the path, and with it the file name.
  return truncateText(`${verb} ${!file || file.endsWith("…") || file.startsWith("{") ? "a file" : file}`, ISLAND_LIMITS.step);
}

/** How far a run is: its tool calls so far and the one it is on. */
export function islandProgress(events: readonly AgentRunEvent[] = []): Pick<IslandRun, "steps" | "step"> {
  const steps = events.filter((event) => event.kind === "tool_use").length;
  if (steps === 0) return {};
  const latest = events.findLast((event) => event.kind === "tool_use" || event.kind === "text");
  return { steps, ...(latest?.kind === "tool_use" ? { step: stepLabel(latest.tool, latest.summary) } : {}) };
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
