import type { AgentRun, ClaudeSession, Inbox, InboxItem, MarkInboxRead } from "@tesseract/protocol";
import type { ChoiceOption } from "../../components/ChoiceDropdown/model";
import { formatRelativeTime } from "../agents/format";
import { attentionOpenTarget, chatTitle, isAttentionItem, type ForkLookup, type ProjectNames } from "../agents/model";
import { notificationText } from "../agents/notify";
import { projectBadge, type ProjectBadge } from "../agents/tints";
import { ALL_INBOX_PROJECTS, INBOX_KIND_META, INBOX_SECTIONS } from "./constants";
import { INBOX_KIND_LABELS, INBOX_LABELS, INBOX_SECTION_LABELS } from "./labels";
import type { InboxRowModel, InboxRowSection, InboxSection, InboxSectionId, InboxTarget } from "./types";

export const isUnread = (item: Pick<InboxItem, "readAt">): boolean => item.readAt === null;

export const needsAttention = (item: InboxItem): boolean => isUnread(item) && isAttentionItem(item);

function sortInbox(items: readonly InboxItem[]): InboxItem[] {
  return [...items].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

function sectionOf(item: InboxItem): InboxSectionId {
  if (needsAttention(item)) return "attention";
  return isUnread(item) ? "unread" : "earlier";
}

export function groupInbox(items: readonly InboxItem[]): InboxSection[] {
  const sorted = sortInbox(items);
  return INBOX_SECTIONS.map((id) => ({ id, items: sorted.filter((item) => sectionOf(item) === id) })).filter((section) => section.items.length > 0);
}

export function markInboxRead(inbox: Inbox, body: MarkInboxRead, readAt: string): Inbox {
  const ids = "ids" in body ? new Set(body.ids) : null;
  const marked = inbox.items.filter((item) => isUnread(item) && (ids === null || ids.has(item.id)));
  const markedIds = new Set(marked.map((item) => item.id));
  return {
    items: inbox.items.map((item) => (markedIds.has(item.id) ? { ...item, readAt } : item)),
    unreadCount: ids === null ? 0 : Math.max(0, inbox.unreadCount - marked.length),
    attentionCount: ids === null ? 0 : Math.max(0, inbox.attentionCount - marked.filter(isAttentionItem).length),
  };
}

/** Every project in the inbox by name, after "All projects"; empty when there is nothing to choose between. */
export function inboxProjectOptions(items: readonly Pick<InboxItem, "projectId">[], names: ProjectNames): ChoiceOption[] {
  const ids = [...new Set(items.flatMap((item) => (item.projectId ? [item.projectId] : [])))];
  if (ids.length < 2) return [];
  const options = ids.map((id) => ({ id, label: names[id] ?? id })).sort((a, b) => a.label.localeCompare(b.label));
  return [{ id: ALL_INBOX_PROJECTS, label: INBOX_LABELS.allProjects }, ...options];
}

export function filterInbox(items: readonly InboxItem[], projectId: string): readonly InboxItem[] {
  return projectId === ALL_INBOX_PROJECTS ? items : items.filter((item) => item.projectId === projectId);
}

type ChatRef = Pick<InboxItem, "agentRunId" | "sessionId">;

/** Finds the title the sidebar shows for a chat: the newest one written for it, else the Claude Code session's. */
export function chatTitleLookup(runs: readonly AgentRun[], sessions: readonly ClaudeSession[], claudeTitles: boolean): (ref: ChatRef) => string | null {
  const byRun = new Map<string, string>();
  const bySession = new Map<string, string>();
  for (const session of sessions) if (session.title?.trim()) bySession.set(session.sessionId, session.title.trim());
  const chats = new Map<string, Pick<AgentRun, "prompt" | "title">>();
  for (const run of [...runs].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    const known = run.sessionId ? chats.get(run.sessionId) : undefined;
    const chat = { prompt: known?.prompt ?? run.prompt, title: run.title || known?.title || null };
    if (run.sessionId) chats.set(run.sessionId, chat);
    const title = chatTitle(chat, claudeTitles);
    byRun.set(run.id, title);
    if (run.sessionId) bySession.set(run.sessionId, title);
  }
  return ({ agentRunId, sessionId }) => (sessionId && bySession.get(sessionId)) || (agentRunId && byRun.get(agentRunId)) || null;
}

/** What opening an item shows: the verdict, file, run, terminal, chat or project it is about. */
export function inboxTarget(item: InboxItem, runs: readonly AgentRun[], sessions: readonly ClaudeSession[]): InboxTarget | null {
  if (item.verdictId) return { page: "verdicts", params: { verdictId: item.verdictId } };
  const target = attentionOpenTarget(item);
  if (target?.kind === "file") return { page: "files", params: { artifactId: target.artifactId, projectId: target.projectId } };
  if (target?.kind === "run") return { page: "agents", params: { runId: target.runId } };
  if (target?.kind === "terminal") return { page: "terminals", params: { terminalId: target.terminalId } };
  if (item.sessionId) {
    const latest = runs.filter((run) => run.sessionId === item.sessionId).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
    if (latest) return { page: "agents", params: { runId: latest.id } };
    const session = sessions.find((candidate) => candidate.sessionId === item.sessionId);
    if (session) return { page: "agents", params: { session } };
  }
  return item.projectId ? { page: "projects", params: { projectId: item.projectId } } : null;
}

export interface InboxRowContext {
  names: ProjectNames;
  badges: Readonly<Record<string, ProjectBadge>>;
  titleOf(ref: ChatRef): string | null;
  forkOf: ForkLookup;
  now: number;
}

export function inboxRow(item: InboxItem, { names, badges, titleOf, forkOf, now }: InboxRowContext): InboxRowModel {
  const meta = INBOX_KIND_META[item.kind];
  return {
    item,
    title: (meta.chat ? titleOf(item) : null) ?? item.title,
    fork: meta.chat ? forkOf({ id: item.agentRunId ?? "", sessionId: item.sessionId }) : null,
    project: item.projectId ? (names[item.projectId] ?? item.projectId) : null,
    kindLabel: INBOX_KIND_LABELS[item.kind],
    preview: notificationText(item.body).replace(/\s+/g, " "),
    time: formatRelativeTime(item.updatedAt, now),
    logo: projectBadge(item.projectId, badges).logo,
    meta,
    unread: isUnread(item),
    attention: needsAttention(item),
  };
}

export function inboxRowSections(items: readonly InboxItem[], context: InboxRowContext): InboxRowSection[] {
  return groupInbox(items).map((section) => ({
    id: section.id,
    title: INBOX_SECTION_LABELS[section.id],
    rows: section.items.map((item) => inboxRow(item, context)),
  }));
}
