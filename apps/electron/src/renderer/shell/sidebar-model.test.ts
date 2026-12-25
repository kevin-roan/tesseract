import type { AgentRun, Project } from "@tesseract/protocol";
import { describe, expect, it } from "vitest";
import { agentsBadge, chatRunId, sidebarProjectItems, sidebarRecentChats } from "./sidebar-model";

function project(id: string, lastCommit: string | null = null): Project {
  return {
    id,
    name: id,
    path: `/workspace/${id}`,
    framework: "unknown",
    packageManager: null,
    scripts: [],
    dependenciesInstalled: null,
    buildTargets: [],
    git: lastCommit ? { branch: "main", dirty: false, ahead: 0, behind: 0, lastCommit: { sha: "a", subject: "s", date: lastCommit } } : null,
    confidential: false,
    claudeAccountId: null,
    runtime: "sandbox",
  } as Project;
}

function run(id: string, projectId: string | null, state: AgentRun["state"], startedAt: string): AgentRun {
  return {
    id,
    projectId,
    prompt: `\n  ${id} prompt\nsecond line`,
    title: null,
    agent: "claude",
    providerId: null,
    mode: null,
    model: null,
    effort: null,
    attachments: [],
    sessionId: null,
    claudeAccountId: null,
    state,
    startedAt,
    endedAt: null,
    usage: null,
    result: null,
    error: null,
    archivedAt: null,
  } as AgentRun;
}

const NOW = Date.parse("2026-10-07T12:00:00Z") / 1000;

describe("sidebar recent chats", () => {
  const now = Date.parse("2026-01-10T00:00:00Z") / 1000;

  it("lists chats from every project, running first and then newest, up to the limit", () => {
    const runs = [
      run("old", "a", "succeeded", "2026-01-01T00:00:00Z"),
      run("new", "b", "succeeded", "2026-01-09T00:00:00Z"),
      run("live", null, "running", "2026-01-05T00:00:00Z"),
    ];
    expect(sidebarRecentChats(runs, now).map((chat) => chat.id)).toEqual(["live", "new", "old"]);
    expect(sidebarRecentChats(runs, now, false, undefined, 2).map((chat) => chat.id)).toEqual(["live", "new"]);
    const marked = runs.map((entry) => (entry.id === "old" ? { ...entry, needsMe: true } : entry));
    expect(sidebarRecentChats(marked, now, false, undefined, 2).map((chat) => chat.id)).toEqual(["live", "new", "old"]);
  });
});

describe("sidebar model", () => {
  it("sorts running projects first and puts unassigned runs last", () => {
    const items = sidebarProjectItems(
      [project("alpha", "2026-10-07T10:00:00Z"), project("beta", "2026-10-01T10:00:00Z")],
      [run("r1", "beta", "running", "2026-10-07T11:00:00Z"), run("r2", null, "succeeded", "2026-10-07T11:30:00Z"), run("r3", "ghost", "failed", "2026-10-06T11:30:00Z")],
      NOW,
    );
    expect(items.map((item) => item.id)).toEqual(["beta", "alpha", null]);
    expect(items[0]?.running).toBe(1);
    expect(items[0]?.runs[0]).toMatchObject({ title: "r1 prompt", tone: "info", running: true });
    expect(items[2]?.runs.map((entry) => entry.id)).toEqual(["r2", "r3"]);
  });

  it("leaves out hidden projects without moving their chats to no project", () => {
    const items = sidebarProjectItems([project("alpha"), { ...project("beta"), hidden: true }], [run("r1", "beta", "running", "2026-10-07T11:00:00Z")], NOW);
    expect(items.map((item) => item.id)).toEqual(["alpha"]);
  });

  it("shows Claude's title only when Claude titles are on", () => {
    const titled = { ...run("r1", "alpha", "succeeded", "2026-10-07T11:00:00Z"), title: "Port the sidebar" };
    expect(sidebarProjectItems([project("alpha")], [titled], NOW)[0]?.runs[0]?.title).toBe("r1 prompt");
    expect(sidebarProjectItems([project("alpha")], [titled], NOW, "No project", [], true)[0]?.runs[0]?.title).toBe("Port the sidebar");
    const untitled = run("r2", "alpha", "succeeded", "2026-10-07T11:00:00Z");
    expect(sidebarProjectItems([project("alpha")], [untitled], NOW, "No project", [], true)[0]?.runs[0]?.title).toBe("r2 prompt");
  });

  it("names a continued chat after its latest title", () => {
    const chat = (id: string, startedAt: string, title: string) => ({ ...run(id, "alpha", "succeeded", startedAt), sessionId: "s1", title });
    const runs = [chat("r1", "2026-10-07T09:00:00Z", "Fix login"), chat("r2", "2026-10-07T10:00:00Z", "Deploy the relay")];
    expect(sidebarProjectItems([project("alpha")], runs, NOW, "No project", [], true)[0]?.runs[0]?.title).toBe("Deploy the relay");
    expect(sidebarRecentChats(runs, 0, true)[0]?.title).toBe("Deploy the relay");
  });

  it("shows a continued chat once, as its latest run under the chat's first prompt", () => {
    const chat = (id: string, startedAt: string) => ({ ...run(id, "alpha", "succeeded", startedAt), sessionId: "s1" });
    const runs = [chat("r1", "2026-10-07T09:00:00Z"), { ...chat("r3", "2026-10-07T11:00:00Z"), state: "running" as const }, chat("r2", "2026-10-07T10:00:00Z"), run("r4", "alpha", "failed", "2026-10-07T08:00:00Z")];
    const [item] = sidebarProjectItems([project("alpha")], runs, NOW);
    expect(item?.runs.map((entry) => entry.id)).toEqual(["r3", "r4"]);
    expect(item?.runs[0]).toMatchObject({ title: "r1 prompt", running: true });
    expect(item?.running).toBe(1);
  });

  it("keeps a chat together across session id changes via resumedSessionId", () => {
    const r1 = { ...run("r1", "alpha", "succeeded", "2026-10-07T09:00:00Z"), sessionId: "s1", resumedSessionId: null };
    const r2 = { ...run("r2", "alpha", "succeeded", "2026-10-07T10:00:00Z"), sessionId: "s2", resumedSessionId: "s1" };
    const r3 = { ...run("r3", "alpha", "running", "2026-10-07T11:00:00Z"), sessionId: "s3", resumedSessionId: "s2" };
    const runs = [r3, r2, r1];
    const [item] = sidebarProjectItems([project("alpha")], runs, NOW);
    expect(item?.runs.map((entry) => entry.id)).toEqual(["r3"]);
    expect(item?.runs[0]?.title).toBe("r1 prompt");
    expect(chatRunId(runs, "r1")).toBe("r3");
  });

  it("caps the runs per project and counts the agents badge", () => {
    const runs = Array.from({ length: 7 }, (_, index) => run(`r${index}`, "alpha", "succeeded", `2026-10-0${index + 1}T00:00:00Z`));
    const [item] = sidebarProjectItems([project("alpha")], runs, NOW);
    expect(item?.runs).toHaveLength(5);
    expect(item?.runs[0]?.id).toBe("r6");
    expect(agentsBadge([run("x", null, "running", "2026-10-07T00:00:00Z")], 2)).toBe(3);
  });

  it("folds projects without recent Claude use under older projects, counting Claude Code chats", () => {
    const items = sidebarProjectItems(
      [project("cli", "2026-01-01T00:00:00Z"), project("app"), project("stale", "2026-10-07T00:00:00Z"), project("gone")],
      [run("r1", "app", "succeeded", "2026-10-01T00:00:00Z"), run("r2", "gone", "succeeded", "2026-07-01T00:00:00Z")],
      NOW,
      "No project",
      [
        { projectId: "cli", lastActiveAt: "2026-10-07T11:00:00Z" },
        { projectId: "gone", lastActiveAt: "2026-08-01T00:00:00Z" },
      ],
    );
    expect(items.map((item) => [item.id, item.older])).toEqual([
      ["cli", false],
      ["app", false],
      ["gone", true],
      ["stale", true],
    ]);
  });

  it("keeps running projects in view and shows everything when nothing was used lately", () => {
    const running = sidebarProjectItems([project("old"), project("busy")], [run("r1", "busy", "running", "2026-01-01T00:00:00Z")], NOW);
    expect(running.find((item) => item.id === "busy")?.older).toBe(false);
    expect(running.find((item) => item.id === "old")?.older).toBe(true);
    const fresh = sidebarProjectItems([project("a"), project("b")], [], NOW);
    expect(fresh.every((item) => !item.older)).toBe(true);
  });

  it("marks finished runs the user has not opened yet", () => {
    const done = { ...run("done", "alpha", "succeeded", "2026-10-07T10:00:00Z"), endedAt: "2026-10-07T11:00:00Z" };
    const opened = { ...run("opened", "alpha", "succeeded", "2026-10-07T09:00:00Z"), endedAt: "2026-10-07T11:00:00Z" };
    const seen = { since: Date.parse("2026-10-07T00:00:00Z"), ids: ["opened"] };
    const [item] = sidebarProjectItems([project("alpha")], [done, opened, run("live", "alpha", "running", "2026-10-07T11:30:00Z")], NOW, undefined, [], false, seen);
    expect(Object.fromEntries(item?.runs.map((entry) => [entry.id, entry.unseen]) ?? [])).toEqual({ live: false, done: true, opened: false });
  });
});

describe("forked chats", () => {
  const original = { ...run("r1", "alpha", "running", "2026-10-07T10:00:00Z"), sessionId: "s1" };
  const fork = { ...run("r2", "alpha", "running", "2026-10-07T11:00:00Z"), forkedFromSessionId: "s1", forkedFromRunId: "r1" };

  it("name their original, in both sidebar lists", () => {
    const expected = { r1: null, r2: { title: "r1 prompt" } };
    const marks = (items: readonly { id: string; fork?: { title: string | null } | null }[]) => Object.fromEntries(items.map((item) => [item.id, item.fork]));
    expect(marks(sidebarRecentChats([original, fork], 0))).toEqual(expected);
    expect(marks(sidebarProjectItems([project("alpha")], [original, fork], 0)[0]!.runs)).toEqual(expected);
  });

  it("are still marked when the original is not listed", () => {
    expect(sidebarRecentChats([fork], 0)[0]?.fork).toEqual({ title: null });
  });
});
