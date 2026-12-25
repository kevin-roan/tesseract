import type { AgentRun, ClaudeSession, Project } from "@tesseract/protocol";
import { runTitle, runTone, workspaceState, type SidebarProjectItem, type SidebarProjectsState, type SidebarRunItem } from "../components/Sidebar";
import { formatRelativeTime } from "../features/agents/format";
import { forkLookup, type ForkLookup } from "../features/agents/model";
import { isUnseenFinish, type SeenRuns } from "../features/agents/seen-runs";
import { frameworkLogo, projectBadge, projectBadges } from "../features/agents/tints";
import { SIDEBAR_MODEL } from "./constants";
import { SHELL_LABELS } from "./labels";

const DAY_MS = 24 * 60 * 60 * 1000;

function timestamp(iso: string | null | undefined): number {
  const value = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(value) ? 0 : value;
}

function runActivity(run: AgentRun): number {
  return Math.max(timestamp(run.endedAt), timestamp(run.startedAt));
}

function compareRuns(a: AgentRun, b: AgentRun): number {
  const running = Number(b.state === "running") - Number(a.state === "running");
  return running || runActivity(b) - runActivity(a);
}

interface Bucket {
  id: string | null;
  name: string;
  logo: string | null;
  tint: number | null;
  color: string | null;
  confidential: boolean;
  runs: Chat[];
  /** Last Claude use: an app run or any Claude Code chat (terminal, CLI). */
  claude: number;
  /** Last commit, only to order projects Claude has not touched. */
  commit: number;
}

const NOTHING_SEEN: SeenRuns = { since: 0, ids: [] };

/** A chat in the sidebar: its latest run, and the run that started it (whose prompt names the chat). */
interface Chat {
  run: AgentRun;
  first: AgentRun;
}

function indexSidebarChats(runs: readonly AgentRun[]): { chats: Chat[]; byRun: Map<string, Chat> } {
  const bySession = new Map<string, Chat>();
  const byRun = new Map<string, Chat>();
  const chats: Chat[] = [];
  for (const run of [...runs].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    if (run.archivedAt) continue;
    const parent = run.resumedSessionId ? bySession.get(run.resumedSessionId) : undefined;
    const chat = parent ?? (run.sessionId ? bySession.get(run.sessionId) : undefined);
    if (!chat) {
      const created = { run, first: run };
      if (run.sessionId) bySession.set(run.sessionId, created);
      byRun.set(run.id, created);
      chats.push(created);
      continue;
    }
    if (run.startedAt > chat.run.startedAt) chat.run = run;
    if (run.startedAt < chat.first.startedAt) chat.first = run;
    if (run.sessionId) bySession.set(run.sessionId, chat);
    byRun.set(run.id, chat);
  }
  return { chats, byRun };
}

export function sidebarChats(runs: readonly AgentRun[]): Chat[] {
  return indexSidebarChats(runs).chats;
}

export function chatRunId(runs: readonly AgentRun[], runId: string): string {
  return indexSidebarChats(runs).byRun.get(runId)?.run.id ?? runId;
}

/** The latest chats across every project, running first, for the sidebar Chats section. Chats that need the user stay past the limit. */
export function sidebarRecentChats(
  runs: readonly AgentRun[],
  nowSeconds: number,
  claudeTitles = false,
  seen: SeenRuns = NOTHING_SEEN,
  limit: number = SIDEBAR_MODEL.recentChats,
  forkOf: ForkLookup = forkLookup(runs, claudeTitles),
  projects: readonly Project[] = [],
): SidebarRunItem[] {
  const badges = projectBadges(projects);
  const names = new Map(projects.map((project) => [project.id, project.name || project.id]));
  return sidebarChats(runs)
    .sort((a, b) => compareRuns(a.run, b.run))
    .filter(({ run }, index) => index < limit || run.needsMe)
    .map(({ run, first }) => {
      const badge = run.projectId && names.has(run.projectId) ? projectBadge(run.projectId, badges) : null;
      return {
        id: run.id,
        title: (claudeTitles && (run.title || first.title)) || runTitle(first.prompt, SHELL_LABELS.untitledRun),
        tone: runTone(run.state),
        running: run.state === "running",
        unseen: isUnseenFinish(run, seen),
        needsMe: run.needsMe ?? false,
        fork: forkOf(run),
        time: formatRelativeTime(run.startedAt, nowSeconds),
        ...(badge && run.projectId
          ? {
              projectName: names.get(run.projectId) ?? run.projectId,
              projectTint: badge.tint,
              projectColor: badge.color ?? null,
            }
          : {}),
      };
    });
}

export type SessionActivity = Pick<ClaudeSession, "projectId" | "lastActiveAt">;

export function sidebarProjectItems(
  projects: readonly Project[],
  runs: readonly AgentRun[],
  nowSeconds: number,
  unassignedName: string = SHELL_LABELS.noProject,
  sessions: readonly SessionActivity[] = [],
  claudeTitles = false,
  seen: SeenRuns = NOTHING_SEEN,
  forkOf: ForkLookup = forkLookup(runs, claudeTitles),
): SidebarProjectItem[] {
  const buckets = new Map<string | null, Bucket>();
  const badges = projectBadges(projects);
  for (const project of projects) {
    const badge = projectBadge(project.id, badges);
    buckets.set(project.id, {
      id: project.id,
      name: project.name || project.id,
      logo: frameworkLogo(project.framework),
      tint: badge.tint,
      color: badge.color ?? null,
      confidential: project.confidential,
      runs: [],
      claude: 0,
      commit: timestamp(project.git?.lastCommit?.date),
    });
  }
  for (const session of sessions) {
    const bucket = session.projectId ? buckets.get(session.projectId) : undefined;
    if (bucket) bucket.claude = Math.max(bucket.claude, timestamp(session.lastActiveAt));
  }
  for (const chat of sidebarChats(runs)) {
    const { run } = chat;
    const key = run.projectId && buckets.has(run.projectId) ? run.projectId : null;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { id: null, name: unassignedName, logo: null, tint: null, color: null, confidential: false, runs: [], claude: 0, commit: 0 };
      buckets.set(null, bucket);
    }
    bucket.runs.push(chat);
    bucket.claude = Math.max(bucket.claude, runActivity(run));
  }
  const cutoff = nowSeconds * 1000 - SIDEBAR_MODEL.recentDays * DAY_MS;
  const recent = (bucket: Bucket, running: number) => bucket.id === null || running > 0 || bucket.claude >= cutoff;
  const hidden = new Set(projects.filter((project) => project.hidden).map((project) => project.id));
  const ranked = [...buckets.values()]
    .filter((bucket) => bucket.id === null || !hidden.has(bucket.id))
    .map((bucket) => ({ bucket, running: bucket.runs.filter(({ run }) => run.state === "running").length }))
    .sort(
      (a, b) =>
        Number(a.bucket.id === null) - Number(b.bucket.id === null) ||
        b.running - a.running ||
        b.bucket.claude - a.bucket.claude ||
        b.bucket.commit - a.bucket.commit ||
        a.bucket.name.localeCompare(b.bucket.name, undefined, { sensitivity: "base" }),
    );
  /** With nothing used lately (a fresh install), every project shows rather than none. */
  const anyRecent = ranked.some(({ bucket, running }) => bucket.id !== null && recent(bucket, running));
  return ranked.map(({ bucket, running }) => ({
    id: bucket.id,
    name: bucket.name,
    logo: bucket.logo,
    tint: bucket.tint,
    color: bucket.color,
    confidential: bucket.confidential,
    running,
    older: anyRecent && !recent(bucket, running),
    runs: [...bucket.runs]
      .sort((a, b) => compareRuns(a.run, b.run))
      .filter(({ run }, index) => index < SIDEBAR_MODEL.runsPerProject || run.needsMe)
      .map(({ run, first }) => ({
        id: run.id,
        title: (claudeTitles && (run.title || first.title)) || runTitle(first.prompt, SHELL_LABELS.untitledRun),
        tone: runTone(run.state),
        running: run.state === "running",
        unseen: isUnseenFinish(run, seen),
        needsMe: run.needsMe ?? false,
        fork: forkOf(run),
        time: formatRelativeTime(run.startedAt, nowSeconds),
      })),
  }));
}

export function sidebarProjectsState(online: boolean, projects: readonly Project[] | null, itemCount: number): SidebarProjectsState {
  return workspaceState(online, projects !== null, itemCount);
}

export function agentsBadge(runs: readonly AgentRun[], attention: number): number {
  return runs.filter((run) => run.state === "running").length + attention;
}
