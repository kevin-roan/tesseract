import { sampleAgentRun, sampleClaudeSession, sampleInbox } from "@tesseract/protocol/fixtures";
import type { AgentRun, ClaudeSession } from "@tesseract/protocol";

import {
  buildConversations,
  chatTitleLookup,
  conversationGroupKey,
  filterConversations,
  folderName,
  groupConversations,
  inChatRange,
  promptTitle,
} from "@/features/chats/utils/conversations";
import { conversationOrigin } from "@/features/chats/utils/describe";

const run = (patch: Partial<AgentRun>): AgentRun => ({ ...sampleAgentRun, sessionId: null, resumedSessionId: null, ...patch });
const session = (patch: Partial<ClaudeSession>): ClaudeSession => ({ ...sampleClaudeSession, agentRunId: null, terminalId: null, active: false, ...patch });
const name = (id: string | null) => (id ? `Project ${id}` : null);

describe("buildConversations", () => {
  it("merges a session with its newest run and lists runs without a session", () => {
    const items = buildConversations({
      sessions: [session({ sessionId: "s1", lastActiveAt: "2026-11-25T10:00:00.000Z" })],
      runs: [
        run({ id: "run_a", sessionId: "s1", state: "failed", startedAt: "2026-11-25T09:00:00.000Z" }),
        run({ id: "run_b", state: "running", startedAt: "2026-11-25T11:00:00.000Z", endedAt: null, prompt: "# Ship it" }),
      ],
    });
    expect(items.map(({ id, state, title }) => ({ id, state, title }))).toEqual([
      { id: "run_b", state: "running", title: "Ship it" },
      { id: "s1", state: "failed", title: sampleClaudeSession.title },
    ]);
    expect(items[1]!.target).toEqual({ kind: "agentRun", id: "run_a" });
  });

  it("keeps an old chat listed while the user marked it", () => {
    const old = { startedAt: "2020-01-01T00:00:00.000Z", endedAt: "2020-01-01T00:01:00.000Z", state: "succeeded" as const };
    const items = buildConversations({ runs: [run({ id: "run_a", needsMe: true, ...old }), run({ id: "run_b", ...old })] });
    expect(inChatRange(items, "recent", Date.parse("2026-11-25T10:00:00.000Z")).map(({ id, needsMe }) => ({ id, needsMe }))).toEqual([{ id: "run_a", needsMe: true }]);
  });

  it("shows a follow-up that got a new session id once", () => {
    const items = buildConversations({
      sessions: [session({ sessionId: "old" }), session({ sessionId: "new" })],
      runs: [
        run({ id: "run_1", sessionId: "old", startedAt: "2026-11-25T09:00:00.000Z" }),
        run({ id: "run_2", sessionId: "new", resumedSessionId: "old", startedAt: "2026-11-25T10:00:00.000Z" }),
      ],
    });
    expect(items.map((item) => item.id)).toEqual(["new"]);
  });

  it("lists a fork beside its original, each with its own runs to delete", () => {
    const items = buildConversations({
      sessions: [session({ sessionId: "s1", lastActiveAt: "2026-11-25T09:00:00.000Z" }), session({ sessionId: "f1", lastActiveAt: "2026-11-25T11:00:00.000Z" })],
      runs: [
        run({ id: "run_a", sessionId: "s1", startedAt: "2026-11-25T09:00:00.000Z" }),
        run({ id: "run_f", sessionId: "f1", forkedFromRunId: "run_a", forkedFromSessionId: "s1", startedAt: "2026-11-25T10:00:00.000Z" }),
        run({ id: "run_g", sessionId: "f1", resumedSessionId: "f1", startedAt: "2026-11-25T11:00:00.000Z" }),
      ],
    });
    expect(items.map(({ id, fork, removal }) => ({ id, fork, removal }))).toEqual([
      { id: "f1", fork: { title: expect.any(String), runId: "run_a" }, removal: { sessionIds: ["f1"], runIds: ["run_g"] } },
      { id: "s1", fork: null, removal: { sessionIds: ["s1"], runIds: ["run_a"] } },
    ]);
    expect(items.map((item) => conversationOrigin(item, name))).toEqual([expect.stringMatching(/^Fork · /), expect.not.stringMatching(/^Fork/)]);
  });

  it("keeps terminal and plain sessions openable", () => {
    const [live, plain] = buildConversations({
      sessions: [
        session({ sessionId: "t", terminalId: "trm_1", active: true, lastActiveAt: "2026-11-25T10:00:00.000Z" }),
        session({ sessionId: "p", lastActiveAt: "2026-11-25T09:00:00.000Z" }),
      ],
    });
    expect(live).toMatchObject({ terminal: true, state: "running", target: { kind: "terminal", id: "trm_1" } });
    expect(plain!.target).toEqual({ kind: "resume", id: "p" });
  });

  it("flags only unread requests", () => {
    const waiting = { ...sampleInbox.items[0]!, kind: "permission" as const, readAt: null, agentRunId: "run_a", sessionId: null };
    const runs = [run({ id: "run_a" })];
    expect(buildConversations({ runs, inbox: [waiting] })[0]!.attention).toBe(true);
    expect(buildConversations({ runs, inbox: [{ ...waiting, readAt: "2026-11-25T10:00:00.000Z" }] })[0]!.attention).toBe(false);
  });
});

describe("chatTitleLookup", () => {
  it("prefers the session's title and names follow-ups after their chat", () => {
    const titleOf = chatTitleLookup(
      [session({ sessionId: "s1", title: "Dark mode" })],
      [
        run({ id: "run_2", sessionId: "new", resumedSessionId: "old", prompt: "commit it", startedAt: "2026-11-25T10:00:00.000Z" }),
        run({ id: "run_1", sessionId: "old", prompt: "Fix login", startedAt: "2026-11-25T09:00:00.000Z" }),
        run({ id: "run_3", sessionId: "s1", prompt: "Add a toggle" }),
        run({ id: "run_4", title: "Ship the build", prompt: "ok do it" }),
      ],
    );
    expect(titleOf({ sessionId: "s1", agentRunId: "run_3" })).toBe("Dark mode");
    expect(titleOf({ sessionId: "new", agentRunId: "run_2" })).toBe("Fix login");
    expect(titleOf({ sessionId: null, agentRunId: "run_4" })).toBe("Ship the build");
    expect(titleOf({ sessionId: "gone", agentRunId: null })).toBeNull();
  });
});

describe("chat titles", () => {
  it("shows the newest run's title over the session's older one", () => {
    const sessions = [session({ sessionId: "s1", title: "Fix login" })];
    const runs = [
      run({ id: "run_1", sessionId: "s1", title: "Fix login", startedAt: "2026-11-25T09:00:00.000Z" }),
      run({ id: "run_2", sessionId: "s1", resumedSessionId: "s1", title: "Deploy the relay", prompt: "do this", startedAt: "2026-11-25T10:00:00.000Z" }),
    ];
    expect(buildConversations({ sessions, runs }).map((item) => item.title)).toEqual(["Deploy the relay"]);
    expect(buildConversations({ runs }).map((item) => item.title)).toEqual(["Deploy the relay"]);
    expect(chatTitleLookup(sessions, runs)({ sessionId: "s1", agentRunId: null })).toBe("Deploy the relay");
  });
});

describe("filtering and grouping", () => {
  const now = new Date(2026, 10, 25, 12).getTime();
  const items = buildConversations({
    runs: [
      run({ id: "r1", projectId: "a", state: "running", prompt: "Fix login", startedAt: new Date(now - 3_600_000).toISOString(), endedAt: null }),
      run({ id: "r2", projectId: null, state: "succeeded", prompt: "Write docs", startedAt: new Date(now - 26 * 3_600_000).toISOString(), endedAt: null }),
    ],
  });
  const ids = (query: Partial<Parameters<typeof filterConversations>[1]>) =>
    filterConversations(items, { filter: "all", projectId: null, query: "", projectName: name, ...query }).map((item) => item.id);

  it("filters by state, project and text", () => {
    expect(ids({ filter: "running" })).toEqual(["r1"]);
    expect(ids({ projectId: "none" })).toEqual(["r2"]);
    expect(ids({ query: " DOCS " })).toEqual(["r2"]);
    expect(ids({ query: "project a" })).toEqual(["r1"]);
  });

  it("groups by day or project", () => {
    expect(groupConversations(items, "date", name, "No project", now).map((section) => section.title)).toEqual(["Today", "Yesterday"]);
    expect(groupConversations(items, "project", name, "No project", now).map((section) => section.title)).toEqual(["Project a", "No project"]);
  });

  it("groups Claude Code chats outside every project by folder, the rest under Other, with the project's framework", () => {
    const chats = buildConversations({
      sessions: [
        session({ sessionId: "loose", projectId: null, cwd: null, lastActiveAt: "2026-11-25T12:00:00.000Z" }),
        session({ sessionId: "scratch-1", projectId: null, cwd: "/home/me/scratch/", lastActiveAt: "2026-11-25T11:00:00.000Z" }),
        session({ sessionId: "app", projectId: "a", cwd: "/home/me/app", lastActiveAt: "2026-11-25T10:00:00.000Z" }),
        session({ sessionId: "scratch-2", projectId: null, cwd: "/home/me/scratch/", lastActiveAt: "2026-11-25T09:00:00.000Z" }),
      ],
    });
    const sections = groupConversations(chats, "project", name, "Other", now, (id) => (id === "a" ? "vite" : undefined));
    expect(sections.map(({ title, framework, data }) => ({ title, framework, ids: data.map((item) => item.id) }))).toEqual([
      { title: "scratch", framework: undefined, ids: ["scratch-1", "scratch-2"] },
      { title: "Project a", framework: "vite", ids: ["app"] },
      { title: "Other", framework: undefined, ids: ["loose"] },
    ]);
    const scratch = conversationGroupKey(chats[1]!);
    expect(filterConversations(chats, { filter: "all", projectId: scratch, query: "", projectName: name }).map((item) => item.id)).toEqual([
      "scratch-1",
      "scratch-2",
    ]);
    expect(filterConversations(chats, { filter: "all", projectId: null, query: "scratch", projectName: name })).toHaveLength(2);
  });

  it("names a folder by its last segment", () => {
    expect(folderName("/home/me/app/")).toBe("app");
    expect(folderName("C:\\code\\site")).toBe("site");
    expect(folderName("/")).toBeNull();
    expect(folderName(null)).toBeNull();
  });

  it("titles a prompt by its first line of text", () => {
    expect(promptTitle("\n- **do** it\nmore")).toBe("**do** it");
  });
});
