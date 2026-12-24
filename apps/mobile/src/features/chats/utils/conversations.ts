import { chatOrigins, isRecentChat, type AgentRun, type ChatRange, type ClaudeSession, type InboxItem } from "@tesseract/protocol";

import { latestTurns } from "@/features/chat/utils/messages";
import { needsAttention } from "@/features/inbox/utils/group";
import type { Tone } from "@/lib/tone";

import { sessionTarget, sessionTitle, type SessionTarget } from "./sessions";

export type ConversationState = "running" | "succeeded" | "failed" | "cancelled" | "idle";

export type Conversation = {
  id: string;
  title: string;
  /** The latest reply (or error), for cards that show more than the title. */
  preview: string | null;
  projectId: string | null;
  /** The folder Claude ran in, for chats that belong to no project. */
  cwd: string | null;
  state: ConversationState;
  /** When the chat began. */
  createdAt: string;
  updatedAt: string;
  tokens: number | null;
  attention: boolean;
  terminal: boolean;
  /** Began as a copy of another chat. */
  forked: boolean;
  searchText: string;
  target: SessionTarget;
  /** The chat's latest Claude run, which a verdict can watch; null for chats started outside Tesseract. */
  runId: string | null;
  /** What deleting this chat removes on the computer. */
  removal: { sessionIds: string[]; runIds: string[] };
};

export type ConversationFilter = "all" | "running" | "attention";
export type ConversationGrouping = "date" | "project";
export type ConversationSection = { key: string; title: string; framework?: string; data: Conversation[] };

export const NO_PROJECT_KEY = "none";

const FOLDER_KEY = "folder:";

/** The last segment of a path: `/home/me/app/` → `app`. */
export function folderName(path: string | null): string | null {
  return path?.split(/[\\/]+/).filter(Boolean).at(-1) ?? null;
}

/** Chats group by project; chats outside every project by their folder, else under one "other" key. */
export function conversationGroupKey(item: Pick<Conversation, "projectId" | "cwd">): string {
  if (item.projectId) return item.projectId;
  return item.cwd && folderName(item.cwd) ? `${FOLDER_KEY}${item.cwd}` : NO_PROJECT_KEY;
}

/** Where a chat happened: its project's name, or the folder's name for a chat outside every project. */
export function conversationPlace(item: Pick<Conversation, "projectId" | "cwd">, projectName: (projectId: string | null) => string | null): string | null {
  return item.projectId ? projectName(item.projectId) : folderName(item.cwd);
}

export const CONVERSATION_TONES: Record<ConversationState, Tone> = {
  running: "info",
  succeeded: "success",
  failed: "danger",
  cancelled: "neutral",
  idle: "neutral",
};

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
  const oldestFirst = [...runs].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  for (const run of oldestFirst) {
    const chat = run.resumedSessionId ?? run.sessionId;
    const title = run.title?.trim() || (chat ? bySession.get(chat) : undefined) || promptTitle(run.prompt);
    if (!title) continue;
    byRun.set(run.id, title);
    if (run.sessionId) bySession.set(run.sessionId, title);
  }
  for (const session of sessions) {
    const title = session.title?.trim();
    if (!title) continue;
    bySession.set(session.sessionId, title);
    if (session.agentRunId) byRun.set(session.agentRunId, title);
  }
  return ({ agentRunId, sessionId }) =>
    (sessionId ? bySession.get(sessionId) : undefined) ?? (agentRunId ? byRun.get(agentRunId) : undefined) ?? null;
}

type AttentionItem = Pick<InboxItem, "kind" | "readAt" | "agentRunId" | "sessionId">;

type ConversationSources = {
  sessions?: readonly ClaudeSession[];
  runs?: readonly AgentRun[];
  inbox?: readonly AttentionItem[];
};

const earliest = (a: string, b: string | undefined) => (b && b < a ? b : a);

/** Older chats stay listed while they run or wait for you. */
export function inChatRange(items: Conversation[], range: ChatRange, now: number): Conversation[] {
  if (range === "all") return items;
  return items.filter((item) => item.state === "running" || item.attention || isRecentChat(item.createdAt, now));
}

function runTokens(run: AgentRun): number | null {
  return run.usage?.totalTokens ?? null;
}

/** Sessions of chats that began as a fork, also when a reply moved the chat to a new session id. */
function forkedSessions(runs: readonly AgentRun[]): Set<string> {
  const forked = new Set<string>();
  for (const run of [...runs].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    if (run.sessionId && (run.forkedFromSessionId || (run.resumedSessionId && forked.has(run.resumedSessionId)))) forked.add(run.sessionId);
  }
  return forked;
}

/** One row per chat: Claude sessions enriched with their newest run, plus runs that have no session in the list. */
export function buildConversations({ sessions = [], runs = [], inbox = [] }: ConversationSources): Conversation[] {
  const waitingRuns = new Set<string>();
  const waitingSessions = new Set<string>();
  for (const item of inbox) {
    if (!needsAttention(item)) continue;
    if (item.agentRunId) waitingRuns.add(item.agentRunId);
    else if (item.sessionId) waitingSessions.add(item.sessionId);
  }

  const latest = latestTurns(runs);
  const origins = chatOrigins(runs);
  const forked = forkedSessions(runs);
  const bySession = new Map<string, AgentRun>();
  for (const run of latest) {
    if (!run.sessionId) continue;
    const known = bySession.get(run.sessionId);
    if (!known || known.startedAt < run.startedAt) bySession.set(run.sessionId, run);
  }

  const latestById = new Map(latest.map((run) => [run.id, run]));
  const newest = new Set(latest);
  const old = runs.filter((run) => !newest.has(run));
  const supersededSessions = new Set(old.map((run) => run.sessionId));
  const supersededRuns = new Set(old.map((run) => run.id));
  const covered = new Set<string>();
  const shownSessions = new Set<string>();
  const items: Conversation[] = [];

  // A reply can fork the Claude session, leaving several sessions that belong to one run; keep the newest.
  const newestFirst = [...sessions].sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));
  for (const session of newestFirst) {
    const run = bySession.get(session.sessionId) ?? (session.agentRunId ? latestById.get(session.agentRunId) : undefined);
    if (!run && (supersededSessions.has(session.sessionId) || (session.agentRunId !== null && supersededRuns.has(session.agentRunId)))) continue;
    if (run && covered.has(run.id)) continue;
    if (run) covered.add(run.id);
    shownSessions.add(session.sessionId);
    items.push({
      id: session.sessionId,
      title: sessionTitle(session),
      preview: session.preview ?? run?.result ?? run?.error ?? null,
      projectId: session.projectId ?? run?.projectId ?? null,
      cwd: session.cwd ?? null,
      state: session.active || run?.state === "running" ? "running" : (run?.state ?? "idle"),
      createdAt: earliest(session.startedAt, origins.bySession.get(session.sessionId) ?? (run ? origins.byRun.get(run.id) : undefined)),
      updatedAt: session.lastActiveAt,
      tokens: session.usage.totalTokens,
      attention:
        waitingSessions.has(session.sessionId) ||
        (run !== undefined && waitingRuns.has(run.id)) ||
        (session.agentRunId !== null && waitingRuns.has(session.agentRunId)),
      terminal: session.terminalId !== null,
      forked: forked.has(session.sessionId),
      searchText: [session.title, session.preview, run?.prompt].filter(Boolean).join(" ").toLowerCase(),
      target: run ? { kind: "agentRun", id: run.id } : sessionTarget(session),
      runId: run?.id ?? session.agentRunId,
      removal: { sessionIds: [session.sessionId], runIds: run ? [run.id] : [] },
    });
  }

  for (const run of latest) {
    if (covered.has(run.id) || (run.sessionId !== null && shownSessions.has(run.sessionId))) continue;
    items.push({
      id: run.id,
      title: promptTitle(run.prompt) || sessionTitle({ title: null }),
      preview: run.result ?? run.error ?? null,
      projectId: run.projectId,
      cwd: null,
      state: run.state,
      createdAt: origins.byRun.get(run.id) ?? run.startedAt,
      updatedAt: run.endedAt ?? run.startedAt,
      tokens: runTokens(run),
      attention: waitingRuns.has(run.id) || (run.sessionId !== null && waitingSessions.has(run.sessionId)),
      terminal: false,
      forked: Boolean(run.forkedFromSessionId) || (run.sessionId !== null && forked.has(run.sessionId)),
      searchText: run.prompt.toLowerCase(),
      target: { kind: "agentRun", id: run.id },
      runId: run.id,
      removal: { sessionIds: run.sessionId ? [run.sessionId] : [], runIds: [run.id] },
    });
  }

  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

type ConversationQuery = {
  filter: ConversationFilter;
  projectId: string | null;
  query: string;
  projectName: (projectId: string | null) => string | null;
};

const matchesFilter = (item: Conversation, filter: ConversationFilter) =>
  filter === "all" || (filter === "running" ? item.state === "running" : item.attention);

const matchesProject = (item: Conversation, groupKey: string | null) => groupKey === null || conversationGroupKey(item) === groupKey;

export function filterConversations(items: readonly Conversation[], { filter, projectId, query, projectName }: ConversationQuery): Conversation[] {
  const needle = query.trim().toLowerCase();
  return items.filter(
    (item) =>
      matchesFilter(item, filter) &&
      matchesProject(item, projectId) &&
      (!needle ||
        item.title.toLowerCase().includes(needle) ||
        item.searchText.includes(needle) ||
        (conversationPlace(item, projectName)?.toLowerCase().includes(needle) ?? false)),
  );
}

const DAY_MS = 86_400_000;

function dateBucket(iso: string, now: number): string {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "Earlier";
  if (time >= start.getTime()) return "Today";
  if (time >= start.getTime() - DAY_MS) return "Yesterday";
  return time >= start.getTime() - 7 * DAY_MS ? "Last 7 days" : "Earlier";
}

export function groupConversations(
  items: readonly Conversation[],
  grouping: ConversationGrouping,
  projectName: (projectId: string | null) => string | null,
  noProjectLabel: string,
  now: number,
  frameworkOf: (projectId: string | null) => string | undefined = () => undefined,
): ConversationSection[] {
  const sections = new Map<string, ConversationSection>();
  for (const item of items) {
    const byProject = grouping === "project";
    const key = byProject ? conversationGroupKey(item) : dateBucket(item.updatedAt, now);
    const section = sections.get(key);
    if (section) {
      section.data.push(item);
      continue;
    }
    const framework = byProject ? frameworkOf(item.projectId) : undefined;
    sections.set(key, {
      key,
      title: byProject ? (conversationPlace(item, projectName) ?? noProjectLabel) : key,
      ...(framework ? { framework } : {}),
      data: [item],
    });
  }
  const all = [...sections.values()];
  return grouping === "project" ? [...all.filter(({ key }) => key !== NO_PROJECT_KEY), ...all.filter(({ key }) => key === NO_PROJECT_KEY)] : all;
}
