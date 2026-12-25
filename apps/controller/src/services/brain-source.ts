import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import type { AgentRun, AgentRunEvent } from "@tesseract/protocol";
import type { Repositories } from "../db/repositories";
import type { ClaudeAccountResolver } from "./claude-accounts";
import { messageOf, readLines } from "./transcripts";

const MESSAGE_CHARS = 6_000;
const HISTORY_CHARS = 240_000;
/** Of a history that is too long, the share kept from its start; the rest comes from its end. */
const START_SHARE = 0.2;
const MAX_FILES = 200;
const GAP = "[… part of the chat left out …]";
const TRANSCRIPT_EDIT_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
const EDIT_TOOL = /^(?:(?:multi|notebook|str_?replace_?)?edit|write|apply_?patch|patch|create_?file|write_?file|edit_?file)/i;

export type HistoryEntry = { kind: "user" | "assistant" | "tool"; text: string };
export type ChatHistory = { entries: HistoryEntry[]; editedFiles: string[] };

const clip = (text: string) => (text.length > MESSAGE_CHARS ? `${text.slice(0, MESSAGE_CHARS)}…` : text);

function renderEntry({ kind, text }: HistoryEntry): string {
  if (kind === "tool") return `- ${text}`;
  return `\n${kind === "user" ? "User" : "Agent"}: ${clip(text)}`;
}

/** Whole lines from the start or the end of `lines` that fit in `limit` characters. */
function fitting(lines: readonly string[], limit: number): number {
  let used = 0;
  let count = 0;
  for (const line of lines) {
    used += line.length + 1;
    if (used > limit) break;
    count += 1;
  }
  return count;
}

/** The chat as text: a long one loses its tool calls first, then its middle. */
export function renderHistory(entries: readonly HistoryEntry[], limit = HISTORY_CHARS): string {
  const all = entries.map(renderEntry).join("\n").trim();
  if (all.length <= limit) return all;
  const lines = entries.filter(({ kind }) => kind !== "tool").map(renderEntry);
  const messages = lines.join("\n").trim();
  if (messages.length <= limit) return messages;
  const head = fitting(lines, limit * START_SHARE);
  const rest = lines.slice(head);
  const tail = fitting([...rest].reverse(), limit * (1 - START_SHARE));
  return [...lines.slice(0, head), GAP, ...rest.slice(rest.length - tail)].join("\n").trim();
}

/** Files that a transcript line's tool calls write to. */
export function editedFilesOf(line: string): string[] {
  if (!line.includes('"tool_use"')) return [];
  try {
    const content: unknown = (JSON.parse(line) as { message?: { content?: unknown } } | null)?.message?.content;
    if (!Array.isArray(content)) return [];
    return (content as { type?: unknown; name?: unknown; input?: { file_path?: unknown; notebook_path?: unknown } }[]).flatMap((block) => {
      if (block?.type !== "tool_use" || !TRANSCRIPT_EDIT_TOOLS.has(String(block.name))) return [];
      const path = block.input?.file_path ?? block.input?.notebook_path;
      return typeof path === "string" && path ? [path] : [];
    });
  } catch {
    return [];
  }
}

async function eachLine(path: string, onLine: (line: string) => void): Promise<void> {
  await readLines(path, 0, (await stat(path)).size, onLine);
}

function writtenAfter(line: string, until: number): boolean {
  try {
    const at = (JSON.parse(line) as { timestamp?: unknown } | null)?.timestamp;
    return typeof at === "string" && Date.parse(at) > until;
  } catch {
    return false;
  }
}

/**
 * A Claude chat from its transcript, which also has the turns it was forked from and the ones typed in a terminal.
 * With `until` (ISO time), only what was written up to then.
 */
export async function historyFromTranscript(path: string, until?: string): Promise<ChatHistory> {
  const entries: HistoryEntry[] = [];
  const files = new Set<string>();
  const end = until === undefined ? null : Date.parse(until);
  const isLater = (line: string) => end !== null && writtenAfter(line, end);
  await eachLine(path, (line) => {
    if (isLater(line)) return;
    for (const file of editedFilesOf(line)) files.add(file);
    const message = messageOf(line, "");
    if (!message) return;
    if (message.text) entries.push({ kind: message.role, text: message.text });
    for (const tool of message.tools) entries.push({ kind: "tool", text: tool });
  });
  const subagents = join(path.replace(/\.jsonl$/, ""), "subagents");
  const transcripts = (await readdir(subagents).catch(() => [])).filter((name) => name.endsWith(".jsonl"));
  for (const name of transcripts) {
    await eachLine(join(subagents, name), (line) => {
      if (isLater(line)) return;
      for (const file of editedFilesOf(line)) files.add(file);
    });
  }
  return { entries, editedFiles: [...files].slice(-MAX_FILES) };
}

function eventEntry(event: AgentRunEvent): HistoryEntry[] {
  if (event.kind === "text") return [{ kind: "assistant", text: event.text }];
  if (event.kind === "tool_use") return [{ kind: "tool", text: `${event.tool}: ${event.summary}` }];
  return [];
}

/** The runs of a chat, oldest first, after the ones of the chat it was forked from. */
export function chatRuns(repos: Repositories, runId: string): AgentRun[] {
  const runs: AgentRun[] = [];
  const seen = new Set<string>();
  for (let next: string | null = runId; next && !seen.has(next); ) {
    const ids: string[] = repos.chatRunIds(next);
    const turns: AgentRun[] = ids.filter((id) => !seen.has(id)).flatMap((id) => repos.agentRuns.get(id) ?? []);
    const forkedAt = next === runId ? undefined : repos.agentRuns.get(next)?.startedAt;
    runs.unshift(...turns.filter(({ startedAt }) => forkedAt === undefined || startedAt <= forkedAt));
    for (const id of [next, ...ids]) seen.add(id);
    next = turns.find(({ forkedFromRunId }) => forkedFromRunId)?.forkedFromRunId ?? null;
  }
  return runs;
}

/** A chat from what the controller stored of its runs, for the agents without a transcript. */
export function historyFromRuns(repos: Repositories, runs: readonly AgentRun[]): ChatHistory {
  const events = new Map(runs.map(({ id }) => [id, repos.agentEvents(id)]));
  const entries = runs.flatMap((run): HistoryEntry[] => [{ kind: "user", text: run.prompt }, ...(events.get(run.id) ?? []).flatMap(eventEntry)]);
  const files = [...events.values()]
    .flat()
    .flatMap((event) => (event.kind === "tool_use" && EDIT_TOOL.test(event.tool) && event.summary ? [event.summary] : []));
  return { entries, editedFiles: [...new Set(files)].slice(-MAX_FILES) };
}

const providerOf = ({ providerId, agent }: AgentRun): string => providerId ?? agent;

/** The run whose chat `run` started from as a copy for another provider; null for any other run. */
export function handoffSource(repos: Repositories, run: AgentRun): AgentRun | null {
  const source = run.forkedFromRunId ? repos.agentRuns.get(run.forkedFromRunId) : null;
  return source && providerOf(source) !== providerOf(run) ? source : null;
}

/**
 * The chat of `runs` (see `chatRuns`), whose newest is `run`, up to `until`. A Claude session comes from its
 * transcript; one that was handed over from another provider only has its own turns there, so the turns before
 * the handoff are read from the chat they were copied from.
 */
export async function chatHistory(
  repos: Repositories,
  accounts: Pick<ClaudeAccountResolver, "transcriptPath">,
  runs: readonly AgentRun[],
  run: Pick<AgentRun, "agent" | "sessionId">,
  until?: string,
): Promise<ChatHistory> {
  const handoff = runs.findLastIndex((turn) => handoffSource(repos, turn) !== null);
  const handedOver = runs[handoff];
  const source = handedOver ? handoffSource(repos, handedOver) : null;
  const earlier = source ? await chatHistory(repos, accounts, runs.slice(0, handoff), source, source.endedAt ?? undefined) : null;
  const transcript = run.agent === "claude" && run.sessionId ? accounts.transcriptPath(run.sessionId) : null;
  const fromTranscript = transcript ? await historyFromTranscript(transcript, until) : null;
  const own = fromTranscript?.entries.length ? fromTranscript : historyFromRuns(repos, source ? runs.slice(handoff) : runs);
  if (!earlier) return own;
  return {
    entries: [...earlier.entries, ...own.entries],
    editedFiles: [...new Set([...earlier.editedFiles, ...own.editedFiles])].slice(-MAX_FILES),
  };
}
