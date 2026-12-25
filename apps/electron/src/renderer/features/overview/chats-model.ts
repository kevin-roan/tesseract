import { recentChatRuns, type AgentRun, type ChatRange, type ClaudeSession, type InboxItem, type Project } from "@tesseract/protocol";
import { ALL_PROJECTS_KEY, NO_PROJECT_KEY } from "../agents/constants";
import { formatRelativeTime, formatTokens, joinMeta, parseIso } from "../agents/format";
import {
  attentionForRun,
  chatTitle,
  followUpIds,
  forkLookup,
  isArchived,
  isFinal,
  matchesProjectFilter,
  matchesQuery,
  plainText,
  projectName,
  projectNames,
  runDuration,
  runTotalTokens,
  stateLabel,
  stateTone,
  type ForkLookup,
  type ProjectNames,
} from "../agents/model";
import { isUnseenFinish, type SeenRuns } from "../agents/seen-runs";
import { frameworkLogo, projectBadge, projectBadges, type ProjectBadge } from "../agents/tints";
import {
  DATE_BUCKET_DAYS,
  DATE_BUCKET_ICONS,
  DATE_BUCKETS,
  DEFAULT_CHAT_FILTERS,
  GROUPING_ICONS,
  STATUS_GROUP_ICONS,
  STATUS_GROUPS,
  STATUS_ICONS,
  VIEW_ICONS,
  type StatusGroup,
} from "./chats-constants";
import {
  CHAT_GROUPINGS,
  CHAT_STATUSES,
  CHAT_VIEWS,
  type ChatFilters,
  type ChatGroup,
  type ChatGrouping,
  type ChatProject,
  type ChatRowItem,
  type ChatsPlaceholder,
  type ChatStatus,
  type ChatView,
  type DateBucket,
  type FilterOption,
  type OverviewChatsModel,
  type ProjectFilterChoice,
  type ProjectRowItem,
} from "./chats-types";
import { CHATS_LABELS } from "./labels";

export type SessionActivity = Pick<ClaudeSession, "projectId" | "lastActiveAt">;

export type OverviewChatsData = Omit<
  OverviewChatsModel,
  | "range"
  | "setRange"
  | "setView"
  | "setStatus"
  | "setProject"
  | "setGrouping"
  | "setQuery"
  | "clearFilters"
  | "openChat"
  | "openProject"
  | "showProjectChats"
  | "newChat"
  | "retry"
  | "archive"
  | "unarchive"
>;

export interface ChatsInput {
  filters: ChatFilters;
  /** Non-archived runs, null while loading. */
  runs: readonly AgentRun[] | null;
  /** Archived runs, null until loaded. */
  archived: readonly AgentRun[] | null;
  projects: readonly Project[] | null;
  attention: readonly InboxItem[];
  sessions: readonly SessionActivity[];
  seen: SeenRuns;
  claudeTitles: boolean;
  now: number;
  /** Defaults to every chat. */
  range?: ChatRange;
}

export interface ChatsContext {
  names: ProjectNames;
  badges: Readonly<Record<string, ProjectBadge>>;
  attention: readonly InboxItem[];
  seen: SeenRuns;
  claudeTitles: boolean;
  followUps: ReadonlySet<string>;
  forkOf: ForkLookup;
  now: number;
}

export const NO_PROJECT_CHAT: ChatProject = { id: null, name: CHATS_LABELS.noProject, logo: null, tint: null };

function timestamp(iso: string | null | undefined): number {
  return (parseIso(iso) ?? 0) * 1000;
}

function runActivity(run: Pick<AgentRun, "startedAt" | "endedAt">): number {
  return Math.max(timestamp(run.endedAt), timestamp(run.startedAt));
}

function lastLine(text: string | null | undefined): string {
  const lines = (text ?? "")
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.length ? plainText(lines[lines.length - 1]!) : "";
}

export function chatsContext(input: Omit<ChatsInput, "filters" | "sessions">): ChatsContext {
  const known = [...(input.runs ?? []), ...(input.archived ?? [])];
  return {
    names: projectNames(input.projects),
    badges: projectBadges(input.projects),
    attention: input.attention,
    seen: input.seen,
    claudeTitles: input.claudeTitles,
    followUps: followUpIds(known),
    forkOf: forkLookup(known, input.claudeTitles),
    now: input.now,
  };
}

export function chatProject(projectId: string | null | undefined, ctx: Pick<ChatsContext, "names" | "badges">): ChatProject {
  if (!projectId) return NO_PROJECT_CHAT;
  const badge = projectBadge(projectId, ctx.badges);
  return { id: projectId, name: projectName(projectId, ctx.names), logo: badge.logo, tint: badge.tint, color: badge.color ?? null };
}

export function needsYou(run: Pick<AgentRun, "id" | "sessionId">, attention: readonly InboxItem[]): boolean {
  return attentionForRun(run, attention).length > 0;
}

export function chatRow(run: AgentRun, ctx: ChatsContext): ChatRowItem {
  const archived = isArchived(run);
  const running = run.state === "running";
  const started = parseIso(run.startedAt);
  return {
    id: run.id,
    title: chatTitle(run, ctx.claudeTitles),
    project: chatProject(run.projectId, ctx),
    state: run.state,
    stateLabel: stateLabel(run.state),
    tone: stateTone(run.state),
    running,
    archived,
    unseen: !archived && isUnseenFinish(run, ctx.seen),
    attention: needsYou(run, ctx.attention),
    needsMe: run.needsMe ?? false,
    time: formatRelativeTime(run.startedAt, ctx.now),
    timeTitle: started === null ? "" : new Date(started * 1000).toLocaleString(),
    meta: joinMeta(formatTokens(runTotalTokens(run)), runDuration(run, ctx.now)),
    followUp: ctx.followUps.has(run.id),
    fork: ctx.forkOf(run),
    preview: lastLine(run.state === "failed" ? (run.error ?? run.result) : (run.result ?? run.error)),
    canRetry: !archived && run.state === "failed",
    canArchive: !archived && !running,
    canUnarchive: archived,
  };
}

export function matchesStatus(run: AgentRun, status: ChatStatus, attention: readonly InboxItem[]): boolean {
  const archived = isArchived(run);
  if (status === "archived") return archived;
  if (archived) return false;
  if (status === "running") return run.state === "running";
  if (status === "attention") return needsYou(run, attention);
  if (status === "finished") return isFinal(run);
  return true;
}

export function matchesChatQuery(run: AgentRun, query: string, names: ProjectNames, claudeTitles: boolean): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return matchesQuery(run, needle, names) || chatTitle(run, claudeTitles).toLowerCase().includes(needle);
}

export function compareChats(a: AgentRun, b: AgentRun): number {
  const running = Number(b.state === "running") - Number(a.state === "running");
  return running || (a.startedAt < b.startedAt ? 1 : a.startedAt > b.startedAt ? -1 : 0);
}

function statusPool(status: ChatStatus, runs: readonly AgentRun[] | null, archived: readonly AgentRun[] | null): readonly AgentRun[] {
  return (status === "archived" ? archived : runs) ?? [];
}

export function filterChats(
  filters: Pick<ChatFilters, "status" | "project" | "query">,
  runs: readonly AgentRun[] | null,
  archived: readonly AgentRun[] | null,
  ctx: Pick<ChatsContext, "attention" | "names" | "claudeTitles">,
): AgentRun[] {
  return statusPool(filters.status, runs, archived)
    .filter(
      (run) =>
        matchesStatus(run, filters.status, ctx.attention) &&
        matchesProjectFilter(run.projectId, filters.project) &&
        matchesChatQuery(run, filters.query, ctx.names, ctx.claudeTitles),
    )
    .sort(compareChats);
}

function dayStart(now: number, daysBack: number): number {
  const date = new Date(now * 1000);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - daysBack);
  return date.getTime();
}

export function dateBucket(run: Pick<AgentRun, "state" | "startedAt">, now: number): DateBucket {
  if (run.state === "running") return "running";
  const started = timestamp(run.startedAt);
  if (started >= dayStart(now, 0)) return "today";
  if (started >= dayStart(now, 1)) return "yesterday";
  if (started >= dayStart(now, DATE_BUCKET_DAYS.week)) return "week";
  if (started >= dayStart(now, DATE_BUCKET_DAYS.month)) return "month";
  return "older";
}

export function statusGroup(run: AgentRun, attention: readonly InboxItem[]): StatusGroup {
  return needsYou(run, attention) ? "attention" : run.state;
}

function collect<K>(runs: readonly AgentRun[], keyOf: (run: AgentRun) => K): Map<K, AgentRun[]> {
  const groups = new Map<K, AgentRun[]>();
  for (const run of runs) {
    const key = keyOf(run);
    const list = groups.get(key);
    if (list) list.push(run);
    else groups.set(key, [run]);
  }
  return groups;
}

export function groupChats(runs: readonly AgentRun[], grouping: ChatGrouping, ctx: ChatsContext): ChatGroup[] {
  const rows = (list: readonly AgentRun[]) => list.map((run) => chatRow(run, ctx));
  if (grouping === "date") {
    const groups = collect(runs, (run) => dateBucket(run, ctx.now));
    return DATE_BUCKETS.flatMap((bucket) => {
      const list = groups.get(bucket);
      return list ? [{ key: bucket, label: CHATS_LABELS.dates[bucket], icon: DATE_BUCKET_ICONS[bucket], project: null, items: rows(list) }] : [];
    });
  }
  if (grouping === "status") {
    const groups = collect(runs, (run) => statusGroup(run, ctx.attention));
    return STATUS_GROUPS.flatMap((group) => {
      const list = groups.get(group);
      const label = group === "attention" ? CHATS_LABELS.needsYou : stateLabel(group);
      return list ? [{ key: group, label, icon: STATUS_GROUP_ICONS[group], project: null, items: rows(list) }] : [];
    });
  }
  const groups = collect(runs, (run) => run.projectId || NO_PROJECT_KEY);
  return [...groups.entries()]
    .map(([key, list]) => ({ key, list, latest: Math.max(...list.map(runActivity)) }))
    .sort((a, b) => Number(a.key === NO_PROJECT_KEY) - Number(b.key === NO_PROJECT_KEY) || b.latest - a.latest)
    .map(({ key, list }) => {
      const project = chatProject(key || null, ctx);
      return { key, label: project.name, icon: null, project, items: rows(list) };
    });
}

export function statusOptions(
  runs: readonly AgentRun[] | null,
  archived: readonly AgentRun[] | null,
  project: string,
  attention: readonly InboxItem[],
): FilterOption<ChatStatus>[] {
  return CHAT_STATUSES.map((status) => {
    const pool = status === "archived" ? archived : runs;
    const count = pool === null ? null : pool.filter((run) => matchesStatus(run, status, attention) && matchesProjectFilter(run.projectId, project)).length;
    return { id: status, label: CHATS_LABELS.statuses[status], count, icon: STATUS_ICONS[status] };
  });
}

export function viewOptions(chats: number | null, projects: number | null): FilterOption<ChatView>[] {
  const counts: Record<ChatView, number | null> = { chats, projects };
  return CHAT_VIEWS.map((view) => ({ id: view, label: CHATS_LABELS.views[view], count: counts[view], icon: VIEW_ICONS[view] }));
}

export function groupingOptions(): FilterOption<ChatGrouping>[] {
  return CHAT_GROUPINGS.map((grouping) => ({ id: grouping, label: CHATS_LABELS.groupings[grouping], count: null, icon: GROUPING_ICONS[grouping] }));
}

export function projectFilterChoices(
  filters: Pick<ChatFilters, "status" | "project">,
  runs: readonly AgentRun[] | null,
  archived: readonly AgentRun[] | null,
  ctx: Pick<ChatsContext, "attention" | "names" | "badges">,
): ProjectFilterChoice[] {
  const pool = statusPool(filters.status, runs, archived).filter((run) => matchesStatus(run, filters.status, ctx.attention));
  const counts = new Map<string, number>();
  for (const run of pool) {
    const key = run.projectId || NO_PROJECT_KEY;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  if (filters.project !== ALL_PROJECTS_KEY && !counts.has(filters.project)) counts.set(filters.project, 0);
  const choices = [...counts.entries()].map(([key, count]) => {
    const project = chatProject(key || null, ctx);
    return { id: key, label: project.name, project, count };
  });
  choices.sort((a, b) => Number(a.id === NO_PROJECT_KEY) - Number(b.id === NO_PROJECT_KEY) || a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
  return [{ id: ALL_PROJECTS_KEY, label: CHATS_LABELS.allProjects, project: null, count: pool.length }, ...choices];
}

export function projectFilterLabel(project: string, names: ProjectNames): string | null {
  if (project === ALL_PROJECTS_KEY) return null;
  return project === NO_PROJECT_KEY ? CHATS_LABELS.noProject : projectName(project, names);
}

interface ProjectBucket {
  row: Omit<ProjectRowItem, "lastActive">;
  claude: number;
  commit: number;
}

export function projectRows(
  projects: readonly Project[],
  runs: readonly AgentRun[],
  sessions: readonly SessionActivity[],
  query: string,
  ctx: Pick<ChatsContext, "attention" | "badges" | "now">,
): ProjectRowItem[] {
  const buckets = new Map<string | null, ProjectBucket>();
  for (const project of projects) {
    const badge = projectBadge(project.id, ctx.badges);
    buckets.set(project.id, {
      row: {
        key: project.id,
        project: { id: project.id, name: project.name || project.id, logo: frameworkLogo(project.framework), tint: badge.tint, color: badge.color ?? null },
        framework: project.framework ?? null,
        chats: 0,
        running: 0,
        attention: 0,
        confidential: project.confidential,
        openable: true,
      },
      claude: 0,
      commit: timestamp(project.git?.lastCommit?.date),
    });
  }
  for (const session of sessions) {
    const bucket = session.projectId ? buckets.get(session.projectId) : undefined;
    if (bucket) bucket.claude = Math.max(bucket.claude, timestamp(session.lastActiveAt));
  }
  for (const run of runs) {
    if (isArchived(run)) continue;
    const key = run.projectId && buckets.has(run.projectId) ? run.projectId : null;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        row: { key: NO_PROJECT_KEY, project: NO_PROJECT_CHAT, framework: null, chats: 0, running: 0, attention: 0, confidential: false, openable: false },
        claude: 0,
        commit: 0,
      };
      buckets.set(null, bucket);
    }
    bucket.row.chats += 1;
    if (run.state === "running") bucket.row.running += 1;
    if (needsYou(run, ctx.attention)) bucket.row.attention += 1;
    bucket.claude = Math.max(bucket.claude, runActivity(run));
  }
  const needle = query.trim().toLowerCase();
  const matches = (row: ProjectBucket["row"]) =>
    !needle || [row.project.name, row.project.id ?? "", row.framework ?? ""].some((value) => value.toLowerCase().includes(needle));
  return [...buckets.values()]
    .filter((bucket) => matches(bucket.row))
    .sort(
      (a, b) =>
        Number(a.row.project.id === null) - Number(b.row.project.id === null) ||
        b.row.running - a.row.running ||
        b.claude - a.claude ||
        b.commit - a.commit ||
        a.row.project.name.localeCompare(b.row.project.name, undefined, { sensitivity: "base" }),
    )
    .map((bucket) => ({
      ...bucket.row,
      lastActive: bucket.claude ? formatRelativeTime(new Date(bucket.claude).toISOString(), ctx.now) : "",
    }));
}

export function isFiltered(filters: Pick<ChatFilters, "status" | "project" | "query">): boolean {
  return filters.status !== DEFAULT_CHAT_FILTERS.status || filters.project !== DEFAULT_CHAT_FILTERS.project || filters.query.trim() !== "";
}

export interface PlaceholderInput {
  filters: ChatFilters;
  runs: readonly AgentRun[] | null;
  archived: readonly AgentRun[] | null;
  projects: readonly Project[] | null;
  total: number;
  /** Chats hidden only because they are older than the range. */
  onlyOlder?: boolean;
}

export function chatsPlaceholder({ filters, runs, archived, projects, total, onlyOlder }: PlaceholderInput): ChatsPlaceholder {
  const filtered = isFiltered(filters);
  const empty = (title: string, message: string, canClear: boolean) => ({ kind: "empty" as const, title, message, canClear });
  if (filters.view === "projects") {
    if (projects === null && runs === null) return { kind: "loading" };
    if (total > 0) return null;
    return filters.query.trim()
      ? empty(CHATS_LABELS.noMatchTitle, CHATS_LABELS.noMatchMessage, true)
      : empty(CHATS_LABELS.projectsEmptyTitle, CHATS_LABELS.projectsEmptyMessage, false);
  }
  if (runs === null || (filters.status === "archived" && archived === null)) return { kind: "loading" };
  if (total > 0) return null;
  if (filters.status === "archived" && filters.project === ALL_PROJECTS_KEY && !filters.query.trim()) {
    return empty(CHATS_LABELS.archivedEmptyTitle, CHATS_LABELS.archivedEmptyMessage, false);
  }
  if (!filtered && onlyOlder) return empty(CHATS_LABELS.olderTitle, CHATS_LABELS.olderMessage, false);
  if (!filtered) return empty(CHATS_LABELS.emptyTitle, CHATS_LABELS.emptyMessage, false);
  return empty(CHATS_LABELS.noMatchTitle, CHATS_LABELS.noMatchMessage, true);
}

export function overviewChats(input: ChatsInput): OverviewChatsData {
  const { filters } = input;
  const history = input.runs?.filter((run) => !isArchived(run)) ?? null;
  const runs =
    history && input.range === "recent"
      ? recentChatRuns(history, input.now * 1000, (run) => needsYou(run, input.attention))
      : history;
  const archived = input.archived?.filter(isArchived) ?? null;
  const ctx = chatsContext({ ...input, archived });
  const projects = projectRows(input.projects ?? [], history ?? [], input.sessions, filters.query, ctx);
  const groups = filters.view === "chats" ? groupChats(filterChats(filters, runs, archived, ctx), filters.grouping, ctx) : [];
  const total = filters.view === "chats" ? groups.reduce((sum, group) => sum + group.items.length, 0) : projects.length;
  return {
    filters,
    viewOptions: viewOptions(runs?.length ?? null, input.projects?.length ?? null),
    statusOptions: statusOptions(runs, archived, filters.project, ctx.attention),
    groupingOptions: groupingOptions(),
    projectOptions: projectFilterChoices(filters, runs, archived, ctx),
    projectLabel: projectFilterLabel(filters.project, ctx.names),
    filtered: isFiltered(filters),
    groups,
    projects,
    total,
    placeholder: chatsPlaceholder({
      filters,
      runs,
      archived,
      projects: input.projects,
      total,
      onlyOlder: runs?.length === 0 && (history?.length ?? 0) > 0,
    }),
  };
}
