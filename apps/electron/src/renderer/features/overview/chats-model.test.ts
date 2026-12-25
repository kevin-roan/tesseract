import type { AgentRun, InboxItem, Project } from "@tesseract/protocol";
import { sampleAgentRun, sampleInboxItem } from "@tesseract/protocol/fixtures";
import { describe, expect, it } from "vitest";
import { ALL_PROJECTS_KEY, NO_PROJECT_KEY } from "../agents/constants";
import { DEFAULT_CHAT_FILTERS } from "./chats-constants";
import { chatsPlaceholder, dateBucket, isFiltered, overviewChats, type ChatsInput } from "./chats-model";
import type { ChatFilters } from "./chats-types";
import { CHATS_LABELS } from "./labels";

const NOW = new Date(2026, 9, 7, 12).getTime() / 1000;
const HOUR = 3600;
const DAY = 24 * HOUR;

const ago = (seconds: number) => new Date((NOW - seconds) * 1000).toISOString();

const run = (id: string, patch: Partial<AgentRun> = {}): AgentRun => ({
  ...sampleAgentRun,
  id,
  prompt: `${id} prompt`,
  projectId: "alpha",
  sessionId: null,
  state: "succeeded",
  startedAt: ago(HOUR),
  endedAt: ago(HOUR - 60),
  archivedAt: null,
  ...patch,
});

const item = (patch: Partial<InboxItem>): InboxItem => ({ ...sampleInboxItem, sessionId: null, ...patch });

function project(id: string, patch: Partial<Project> = {}): Project {
  return {
    id,
    name: id,
    path: `/workspace/${id}`,
    framework: "unknown",
    packageManager: null,
    scripts: [],
    dependenciesInstalled: null,
    buildTargets: [],
    git: null,
    confidential: false,
    claudeAccountId: null,
    runtime: "sandbox",
    ...patch,
  } as Project;
}

const RUNS = [
  run("old", { startedAt: ago(40 * DAY), endedAt: ago(40 * DAY) }),
  run("today", { startedAt: ago(HOUR) }),
  run("live", { state: "running", endedAt: null, startedAt: ago(2 * DAY), projectId: "beta" }),
  run("broke", { state: "failed", startedAt: ago(30 * HOUR), projectId: null, error: "first\nboom **now**" }),
  run("asking", { state: "running", endedAt: null, startedAt: ago(10 * 60), projectId: "beta" }),
];
const ARCHIVED = [run("gone", { archivedAt: ago(DAY) })];
const ATTENTION = [item({ agentRunId: "asking" })];

function input(filters: Partial<ChatFilters> = {}, patch: Partial<ChatsInput> = {}): ChatsInput {
  return {
    filters: { ...DEFAULT_CHAT_FILTERS, ...filters },
    runs: RUNS,
    archived: null,
    projects: [project("alpha"), project("beta"), project("idle")],
    attention: ATTENTION,
    sessions: [],
    seen: { since: 0, ids: [] },
    claudeTitles: false,
    now: NOW,
    ...patch,
  };
}

const ids = (model: ReturnType<typeof overviewChats>) => model.groups.flatMap((group) => group.items.map((row) => row.id));

describe("overviewChats filtering", () => {
  it("lists active chats with running first, then newest", () => {
    const model = overviewChats(input({ grouping: "status" }));
    expect(ids(model)).toEqual(["asking", "live", "broke", "today", "old"]);
    expect(model.total).toBe(5);
  });

  it("filters by status", () => {
    expect(ids(overviewChats(input({ status: "running", grouping: "status" })))).toEqual(["asking", "live"]);
    expect(ids(overviewChats(input({ status: "attention" })))).toEqual(["asking"]);
    expect(ids(overviewChats(input({ status: "finished", grouping: "status" }))).sort()).toEqual(["broke", "old", "today"]);
    expect(ids(overviewChats(input({ status: "archived" }, { archived: ARCHIVED })))).toEqual(["gone"]);
  });

  it("drops archived runs from the active list", () => {
    const model = overviewChats(input({}, { runs: [...RUNS, run("stale", { archivedAt: ago(HOUR) })] }));
    expect(ids(model)).not.toContain("stale");
  });

  it("filters by project and query", () => {
    expect(ids(overviewChats(input({ project: "beta" })))).toEqual(["asking", "live"]);
    expect(ids(overviewChats(input({ project: NO_PROJECT_KEY })))).toEqual(["broke"]);
    expect(ids(overviewChats(input({ query: "TODAY" })))).toEqual(["today"]);
    expect(ids(overviewChats(input({ query: "beta" })))).toEqual(["asking", "live"]);
  });

  it("searches Claude titles when they are on", () => {
    const runs = [run("titled", { title: "Fix the dock" })];
    expect(ids(overviewChats(input({ query: "dock" }, { runs, claudeTitles: true })))).toEqual(["titled"]);
    expect(ids(overviewChats(input({ query: "dock" }, { runs })))).toEqual([]);
  });
});

describe("overviewChats rows", () => {
  it("maps a run to a row", () => {
    const [row] = overviewChats(input({ status: "attention" })).groups[0]!.items;
    expect(row).toMatchObject({ id: "asking", title: "asking prompt", running: true, attention: true, canRetry: false, canArchive: false, canUnarchive: false });
    expect(row!.project).toMatchObject({ id: "beta", name: "beta" });
  });

  it("previews the last line of an error and handles no project", () => {
    const row = overviewChats(input({ project: NO_PROJECT_KEY })).groups[0]!.items[0]!;
    expect(row.preview).toBe("boom now");
    expect(row.project).toEqual({ id: null, name: CHATS_LABELS.noProject, logo: null, tint: null });
    expect(row.canRetry).toBe(true);
    expect(row.canArchive).toBe(true);
  });

  it("marks unseen finishes and archived rows", () => {
    const since = (NOW - 2 * HOUR) * 1000;
    const today = overviewChats(input({ query: "today" }, { seen: { since, ids: [] } })).groups[0]!.items[0]!;
    expect(today.unseen).toBe(true);
    expect(today.canRetry).toBe(false);
    const gone = overviewChats(input({ status: "archived" }, { archived: ARCHIVED })).groups[0]!.items[0]!;
    expect(gone).toMatchObject({ archived: true, canRetry: false, canArchive: false, canUnarchive: true, unseen: false });
  });
});

describe("overviewChats grouping", () => {
  it("buckets by date with running first", () => {
    const model = overviewChats(input());
    expect(model.groups.map((group) => [group.key, group.items.map((row) => row.id)])).toEqual([
      ["running", ["asking", "live"]],
      ["today", ["today"]],
      ["yesterday", ["broke"]],
      ["older", ["old"]],
    ]);
    expect(model.groups[0]!.label).toBe(CHATS_LABELS.dates.running);
  });

  it("computes date buckets", () => {
    const at = (seconds: number) => dateBucket({ state: "succeeded", startedAt: ago(seconds) }, NOW);
    expect(at(HOUR)).toBe("today");
    expect(at(13 * HOUR)).toBe("yesterday");
    expect(at(3 * DAY)).toBe("week");
    expect(at(20 * DAY)).toBe("month");
    expect(at(60 * DAY)).toBe("older");
  });

  it("groups by project by latest activity, no project last", () => {
    const model = overviewChats(input({ grouping: "project" }));
    expect(model.groups.map((group) => group.key)).toEqual(["beta", "alpha", NO_PROJECT_KEY]);
    expect(model.groups[2]!.project?.id).toBeNull();
    expect(model.groups[0]!.items.map((row) => row.id)).toEqual(["asking", "live"]);
  });

  it("groups by status with needs-you first", () => {
    const model = overviewChats(input({ grouping: "status" }));
    expect(model.groups.map((group) => [group.key, group.items.length])).toEqual([
      ["attention", 1],
      ["running", 1],
      ["failed", 1],
      ["succeeded", 2],
    ]);
    expect(model.groups[0]!.label).toBe(CHATS_LABELS.needsYou);
  });
});

describe("overviewChats options", () => {
  it("counts statuses, archived only once loaded", () => {
    const counts = (model: ReturnType<typeof overviewChats>) => Object.fromEntries(model.statusOptions.map((option) => [option.id, option.count]));
    expect(counts(overviewChats(input()))).toEqual({ active: 5, running: 2, attention: 1, finished: 3, archived: null });
    expect(counts(overviewChats(input({ project: "alpha" }, { archived: ARCHIVED })))).toEqual({ active: 2, running: 0, attention: 0, finished: 2, archived: 1 });
  });

  it("lists project choices for the current status", () => {
    const model = overviewChats(input({ status: "running", project: "alpha" }));
    expect(model.projectOptions.map((choice) => [choice.id, choice.count])).toEqual([
      [ALL_PROJECTS_KEY, 2],
      ["alpha", 0],
      ["beta", 2],
    ]);
    expect(model.projectLabel).toBe("alpha");
    expect(overviewChats(input()).projectOptions.at(-1)).toMatchObject({ id: NO_PROJECT_KEY, label: CHATS_LABELS.noProject, count: 1 });
    expect(overviewChats(input()).projectLabel).toBeNull();
  });

  it("knows when filters differ from the defaults", () => {
    expect(isFiltered(DEFAULT_CHAT_FILTERS)).toBe(false);
    expect(isFiltered({ ...DEFAULT_CHAT_FILTERS, query: "  " })).toBe(false);
    expect(isFiltered({ ...DEFAULT_CHAT_FILTERS, status: "running" })).toBe(true);
    expect(isFiltered({ ...DEFAULT_CHAT_FILTERS, project: "alpha" })).toBe(true);
    expect(overviewChats(input({ grouping: "project", view: "projects" })).filtered).toBe(false);
  });
});

describe("overviewChats projects", () => {
  it("lists projects like the sidebar with counts and last activity", () => {
    const sessions = [{ projectId: "idle", lastActiveAt: ago(5 * 60) }];
    const model = overviewChats(input({ view: "projects" }, { sessions }));
    expect(model.groups).toEqual([]);
    expect(model.projects.map((row) => row.key)).toEqual(["beta", "idle", "alpha", NO_PROJECT_KEY]);
    expect(model.projects[0]).toMatchObject({ chats: 2, running: 2, attention: 1, openable: true });
    expect(model.projects[1]).toMatchObject({ chats: 0, lastActive: "5m ago" });
    expect(model.projects[3]).toMatchObject({ chats: 1, openable: false, project: { id: null } });
    expect(model.total).toBe(4);
  });

  it("leaves out no project without chats and filters by query only", () => {
    const model = overviewChats(input({ view: "projects", status: "running", query: "al" }, { runs: [run("a")] }));
    expect(model.projects.map((row) => row.key)).toEqual(["alpha"]);
    expect(overviewChats(input({ view: "projects" }, { runs: [] })).projects.at(-1)!.lastActive).toBe("");
  });
});

describe("chatsPlaceholder", () => {
  const placeholder = (filters: Partial<ChatFilters>, patch: Partial<Parameters<typeof chatsPlaceholder>[0]> = {}) =>
    chatsPlaceholder({ filters: { ...DEFAULT_CHAT_FILTERS, ...filters }, runs: [], archived: [], projects: [], total: 0, ...patch });

  it("loads while runs or the archive are missing", () => {
    expect(placeholder({}, { runs: null })).toEqual({ kind: "loading" });
    expect(placeholder({ status: "archived" }, { archived: null })).toEqual({ kind: "loading" });
    expect(placeholder({ view: "projects" }, { runs: null, projects: null })).toEqual({ kind: "loading" });
    expect(placeholder({}, { total: 3 })).toBeNull();
  });

  it("picks the empty variant", () => {
    expect(placeholder({})).toMatchObject({ kind: "empty", title: CHATS_LABELS.emptyTitle, canClear: false });
    expect(placeholder({ status: "archived" })).toMatchObject({ title: CHATS_LABELS.archivedEmptyTitle, canClear: false });
    expect(placeholder({ status: "running" })).toMatchObject({ title: CHATS_LABELS.noMatchTitle, canClear: true });
    expect(placeholder({ query: "x" })).toMatchObject({ title: CHATS_LABELS.noMatchTitle, canClear: true });
    expect(placeholder({ view: "projects" })).toMatchObject({ title: CHATS_LABELS.projectsEmptyTitle, canClear: false });
    expect(placeholder({ view: "projects", query: "x" })).toMatchObject({ title: CHATS_LABELS.noMatchTitle, canClear: true });
  });
});
