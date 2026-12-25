import type { AgentRun, AgentRunEvent, Upload } from "@tesseract/protocol";

export type ChatEventItem = { event: AgentRunEvent; showHeader: boolean };

/** The controller's closing "Run finished in …" / "Run failed …" / "Run cancelled" line; the run screen's brief replaces it. */
const RUN_SUMMARY = /^Run (finished|failed|cancelled)\b/;

export const isRunSummary = (event: AgentRunEvent) => event.kind === "system" && RUN_SUMMARY.test(event.text);

export function toChatEvents(events: AgentRunEvent[]): ChatEventItem[] {
  const shown = events.filter((event) => !isRunSummary(event));
  return shown.map((event, index) => ({
    event,
    showHeader: index === 0 || (event.kind === "text" && shown[index - 1]?.kind !== "text"),
  }));
}

export function lastText(events: AgentRunEvent[]): string | null {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event?.kind === "text") return event.text;
  }
  return null;
}

export function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, "0");
  return `${hours % 12 === 0 ? 12 : hours % 12}:${minutes}${hours < 12 ? "am" : "pm"}`;
}

export type RunAttachments = { audio: Upload | null; images: Upload[]; files: Upload[] };

export function partitionAttachments(uploads: Upload[]): RunAttachments {
  const audio = uploads.find((upload) => upload.kind === "audio") ?? null;
  return {
    audio,
    images: uploads.filter((upload) => upload.kind === "image"),
    files: uploads.filter((upload) => upload.kind !== "image" && upload !== audio),
  };
}

type ChainRun = Pick<AgentRun, "id" | "sessionId" | "resumedSessionId" | "startedAt" | "forkedFromRunId" | "forkedFromSessionId">;

function newestBefore<T extends ChainRun>(runs: readonly T[], run: ChainRun, session: string | null): T | null {
  if (!session) return null;
  let parent: T | null = null;
  for (const candidate of runs) {
    if (candidate.id === run.id || candidate.sessionId !== session || candidate.startedAt >= run.startedAt) continue;
    if (!parent || candidate.startedAt > parent.startedAt) parent = candidate;
  }
  return parent;
}

/** The run `run` followed up on in its own chat: the newest earlier run of the session it resumed. A fork's first run has none. */
export const parentRun = <T extends ChainRun>(runs: readonly T[], run: ChainRun): T | null =>
  newestBefore(runs, run, run.resumedSessionId ?? run.sessionId);

/** The turn shown before `run`: the one it followed up on, or for a fork the one it was forked from, in the other chat. */
function turnBefore<T extends ChainRun>(runs: readonly T[], run: ChainRun): T | null {
  if (run.forkedFromRunId) return runs.find((candidate) => candidate.id === run.forkedFromRunId) ?? null;
  return run.forkedFromSessionId ? newestBefore(runs, run, run.forkedFromSessionId) : parentRun(runs, run);
}

/**
 * The session a chat continues that no run of the app started, e.g. one begun with Claude in a terminal
 * or on the desktop, or the one it was forked from: its earlier messages are not runs here, so the feed cannot show them.
 */
export function externalOrigin<T extends ChainRun>(runs: readonly T[] | undefined, firstTurn: ChainRun): string | null {
  const session = firstTurn.forkedFromSessionId ?? firstTurn.resumedSessionId;
  if (!session || !runs) return null;
  return turnBefore(runs, firstTurn) ? null : session;
}

/** Every run the chat went through before `run`, oldest first, following follow-ups and forks back to where they came from. */
export function earlierTurns<T extends ChainRun>(runs: readonly T[] | undefined, run: ChainRun): T[] {
  if (!runs) return [];
  const chain: T[] = [];
  const seen = new Set([run.id]);
  for (let parent = turnBefore(runs, run); parent && !seen.has(parent.id); parent = turnBefore(runs, parent)) {
    seen.add(parent.id);
    chain.push(parent);
  }
  return chain.reverse();
}

/** The end of `history` (`earlierTurns` of `run`) that is `run`'s own chat, without the turns a fork was copied from. */
export function ownTurns<T extends ChainRun>(history: readonly T[], run: ChainRun | undefined): readonly T[] {
  const isCopy = (turn: ChainRun | undefined) => Boolean(turn?.forkedFromRunId ?? turn?.forkedFromSessionId);
  if (isCopy(run)) return [];
  const start = history.findLastIndex(isCopy);
  return start === -1 ? history : history.slice(start);
}

/** The newest run of the chat `run` belongs to, following follow-ups forward. */
export function latestTurnOf<T extends ChainRun>(runs: readonly T[] | undefined, run: T): T {
  if (!runs) return run;
  let latest = run;
  const seen = new Set([run.id]);
  for (;;) {
    let next: T | null = null;
    for (const candidate of runs) {
      if (seen.has(candidate.id) || parentRun(runs, candidate)?.id !== latest.id) continue;
      if (!next || candidate.startedAt > next.startedAt) next = candidate;
    }
    if (!next) return latest;
    seen.add(next.id);
    latest = next;
  }
}

/** Runs no later run followed up on, so a chat shows once, as its newest message. */
export function latestTurns<T extends ChainRun>(runs: readonly T[]): T[] {
  const parents = new Set<string>();
  for (const run of runs) {
    const parent = parentRun(runs, run);
    if (parent) parents.add(parent.id);
  }
  return runs.filter((run) => !parents.has(run.id));
}
