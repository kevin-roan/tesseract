import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AgentRunDetailSchema, AgentRunSchema, ClaudeSessionListSchema, UsageReportSchema, type AgentRun, type AgentRunDetail } from "@tesseract/protocol";
import { claudeProjectDirName } from "../src/services/claude-sessions";
import { installFakeClaude, installFixture, makeTempDir, removeTempDirs, startTestController, waitFor, writeFiles, type TestController } from "./helpers";

let t: TestController;
let workspace: string;
let bin: string;
let cursorHome: string;
const ownCursorHome = process.env.CURSOR_CONFIG_DIR;

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const post = (body: Record<string, unknown>) => t.json("POST", "/v1/agent/runs", body);

async function startRun(body: Record<string, unknown>): Promise<AgentRun> {
  const { status, body: run } = await post(body);
  if (status !== 201) throw new Error(`run failed to start: ${status} ${JSON.stringify(run)}`);
  return AgentRunSchema.parse(run);
}

const finished = (id: string): Promise<AgentRunDetail> =>
  waitFor(async () => {
    const detail = AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${id}`)).body);
    return detail.state === "running" ? null : detail;
  }, 10_000);

const run = async (body: Record<string, unknown>) => finished((await startRun(body)).id);
const argsOf = (detail: AgentRunDetail) => detail.events.flatMap((event) => (event.kind === "text" && event.text.startsWith("args:") ? [event.text] : []))[0];

/** A finished turn of `sessionId` that ended at `at`. */
async function turn(sessionId: string | null, at: string): Promise<AgentRun> {
  const { events: _events, ...base } = await run({ prompt: "hello" });
  const saved: AgentRun = { ...base, sessionId, startedAt: at, endedAt: at };
  t.controller.services.repos.agentRuns.save(saved);
  return saved;
}

function transcript(sessionId: string, lines: Record<string, unknown>[]): void {
  const dir = join(workspace, ".claude", "projects", claudeProjectDirName(workspace));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${sessionId}.jsonl`), lines.map((line) => `${JSON.stringify({ sessionId, cwd: workspace, ...line })}\n`).join(""));
}

const user = (at: string, content: string) => ({ type: "user", timestamp: at, message: { role: "user", content } });
const assistant = (n: number, at: string, extra: Record<string, unknown> = {}, model = "claude-opus-4-5") => ({
  type: "assistant",
  uuid: uuid(n),
  timestamp: at,
  requestId: `r${n}`,
  message: { id: `m${n}`, role: "assistant", model, usage: { input_tokens: 10, output_tokens: 5 }, content: [{ type: "text", text: `reply ${n}` }] },
  ...extra,
});

const today = new Date().toISOString().slice(0, 10);
const minute = (n: number) => `${today}T00:0${n}:00.000Z`;

beforeAll(async () => {
  workspace = makeTempDir("fork");
  writeFiles(workspace, { "projects/app/.keep": "" });
  bin = makeTempDir("bin");
  cursorHome = makeTempDir("cursor");
  process.env.CURSOR_CONFIG_DIR = cursorHome;
  t = await startTestController({
    workspace,
    env: {
      TESSERACT_CLAUDE_BIN: installFakeClaude(bin),
      TESSERACT_OPENCODE_BIN: installFixture(bin, "fake-opencode.sh", "fake-opencode"),
      TESSERACT_CODEX_BIN: installFixture(bin, "fake-codex.sh", "fake-codex"),
    },
  });
  const { providers } = t.controller.services;
  providers.update("codex", { enabled: true });
  providers.update("antigravity", { enabled: true, config: { binaryPath: installFixture(bin, "fake-handoff-agent.sh", "agy") } });
  providers.update("cursor", { enabled: true, config: { binaryPath: installFixture(bin, "fake-cursor.sh", "cursor-agent") } });
});

afterAll(async () => {
  await t.stop();
  if (ownCursorHome === undefined) delete process.env.CURSOR_CONFIG_DIR;
  else process.env.CURSOR_CONFIG_DIR = ownCursorHome;
  removeTempDirs();
});

describe("forking a Claude chat", () => {
  test("copies the chat up to the run's last reply into a chat of its own", async () => {
    transcript("src-1", [
      user(minute(1), "first"),
      assistant(1, minute(1)),
      assistant(2, minute(2)),
      assistant(3, minute(2), { isSidechain: true }),
      assistant(4, minute(2), {}, "<synthetic>"),
      user(minute(4), "second"),
      assistant(5, minute(4)),
    ]);
    const first = await turn("src-1", minute(3));
    const second = await turn("src-1", minute(5));

    const started = await startRun({ prompt: "another way", fork: { runId: first.id }, autoTitle: true });
    expect(started).toMatchObject({ sessionId: null, resumedSessionId: null, forkedFromSessionId: "src-1", forkedFromRunId: first.id, title: null });
    const done = await finished(started.id);
    expect(argsOf(done)).toEndWith(`--resume src-1 --fork-session --resume-session-at ${uuid(2)}`);
    expect(done.sessionId).toStartWith("sess-fork-");
    expect((await waitFor(async () => AgentRunSchema.parse((await t.json("GET", `/v1/agent/runs/${started.id}`)).body).title, 10_000))).toBe("Fake title for 11 chars");

    expect(argsOf(await run({ prompt: "x", fork: { runId: second.id } }))).toEndWith(`--resume-session-at ${uuid(5)}`);

    const { repos } = t.controller.services;
    expect(repos.chatRunIds(first.id)).toEqual([first.id, second.id]);
    expect(repos.chatRunIds(started.id)).toEqual([started.id]);
    expect(repos.chatRun("src-1")?.id).toBe(second.id);
  });

  test("copies a whole session, and the newest turn even without a transcript", async () => {
    const whole = await run({ prompt: "x", fork: { sessionId: "src-whole" } });
    expect(argsOf(whole)).toEndWith("--resume src-whole --fork-session");
    expect(whole).toMatchObject({ forkedFromSessionId: "src-whole", forkedFromRunId: null });

    const older = await turn("src-gone", minute(1));
    const newest = await turn("src-gone", minute(2));
    expect(argsOf(await run({ prompt: "x", fork: { runId: newest.id } }))).toEndWith("--resume src-gone --fork-session");
    expect((await post({ prompt: "x", fork: { runId: older.id } })).status).toBe(409);
  });

  test("refuses runs that cannot be forked", async () => {
    expect((await post({ prompt: "x", fork: { runId: "run_missing00000" } })).status).toBe(404);
    expect((await post({ prompt: "x", fork: { runId: (await turn(null, minute(1))).id } })).status).toBe(409);
    expect((await post({ prompt: "x", fork: { sessionId: "s" }, resumeSessionId: "s" })).status).toBe(400);
    const slow = await startRun({ prompt: "slow one" });
    expect((await post({ prompt: "x", fork: { runId: slow.id } })).status).toBe(409);
    expect((await t.json("DELETE", `/v1/agent/runs/${slow.id}`)).body).toMatchObject({ forkedFromSessionId: null, forkedFromRunId: null });
  });

  test("a fork cancelled at once never takes the source's session", async () => {
    const started = await startRun({ prompt: "slow fork", fork: { sessionId: "src-cancel" } });
    const cancelled = AgentRunSchema.parse((await t.json("DELETE", `/v1/agent/runs/${started.id}`)).body);
    expect(cancelled.state).toBe("cancelled");
    expect(cancelled.sessionId).not.toBe("src-cancel");
  });

  test("lists source and fork as two chats, counts copied replies once and deletes only the fork", async () => {
    const before = UsageReportSchema.parse((await t.json("GET", "/v1/usage?days=2")).body).totals.messages;
    const copied = [user(minute(1), "the source's prompt"), assistant(11, minute(1))];
    transcript("src-list", copied);
    const source = await turn("src-list", minute(2));
    const fork = await run({ prompt: "the fork's prompt", fork: { sessionId: "src-list" } });
    transcript(fork.sessionId!, [...copied, user(minute(3), "the fork's prompt"), assistant(12, minute(3))]);

    const sessions = async () => ClaudeSessionListSchema.parse((await t.json("GET", "/v1/sessions?all=1")).body);
    const listed = await sessions();
    expect(listed.find(({ sessionId }) => sessionId === "src-list")?.title).toBe("the source's prompt");
    expect(listed.find(({ sessionId }) => sessionId === fork.sessionId)).toMatchObject({ title: "the fork's prompt", startedAt: fork.startedAt });
    expect(UsageReportSchema.parse((await t.json("GET", "/v1/usage?days=2")).body).totals.messages - before).toBe(2);

    // The fake reports another id for the follow-up, whose transcript also begins with the source's prompt.
    const later = await run({ prompt: "a later turn", resumeSessionId: fork.sessionId! });
    expect(later).toMatchObject({ forkedFromSessionId: null, forkedFromRunId: null });
    transcript(later.sessionId!, copied);
    expect((await sessions()).find(({ sessionId }) => sessionId === later.sessionId)?.title).toBe("the fork's prompt");

    await t.controller.services.sessions.delete({ sessionIds: [fork.sessionId!] });
    expect((await sessions()).map(({ sessionId }) => sessionId)).toContain("src-list");
    expect(t.controller.services.repos.agentRuns.get(source.id)).not.toBeNull();
    expect(t.controller.services.repos.agentRuns.get(fork.id)).toBeNull();
  });
});

describe("forking other agents' chats", () => {
  test("OpenCode forks from the newest reply only", async () => {
    const first = await run({ agent: "opencode", prompt: "one", resumeSessionId: "ses_src" });
    const second = await run({ agent: "opencode", prompt: "two", resumeSessionId: "ses_src" });
    const fork = await run({ prompt: "three", fork: { runId: second.id } });
    expect(argsOf(fork)).toEndWith("--session ses_src --fork");
    expect(fork).toMatchObject({ agent: "opencode", sessionId: "ses_fork_of_ses_src", resumedSessionId: null, forkedFromSessionId: "ses_src", forkedFromRunId: second.id });
    expect((await post({ prompt: "x", fork: { runId: first.id } })).status).toBe(409);
  });

  test("Codex forks into a thread of its own and counts only the fork's tokens", async () => {
    const source = await run({ agent: "codex", prompt: "one" });
    expect(source).toMatchObject({ sessionId: "thread-1", usage: { totalTokens: 110 } });
    const fork = await run({ prompt: "two", fork: { runId: source.id } });
    expect(argsOf(fork)).toEndWith(" fork thread-1 -");
    expect(fork).toMatchObject({ agent: "codex", sessionId: "thread-fork", resumedSessionId: null, forkedFromSessionId: "thread-1", usage: { inputTokens: 300 } });
    const later = await run({ prompt: "three", resumeSessionId: fork.sessionId! });
    expect(argsOf(later)).toEndWith(" resume thread-fork -");
    expect(later.usage?.inputTokens).toBe(200);
  });

  test("Antigravity goes on in a copy its server made, with nothing else in the arguments changed", async () => {
    const source = await run({ agent: "antigravity", prompt: "one" });
    const started = await startRun({ prompt: "two", fork: { runId: source.id } });
    expect(started).toMatchObject({ sessionId: null, forkedFromSessionId: source.sessionId });
    const fork = await finished(started.id);
    expect(fork).toMatchObject({ state: "succeeded", agent: "antigravity", sessionId: `${source.sessionId}-copy`, forkedFromRunId: source.id });
    const args = (id: string) => readFileSync(join(bin, `${id}.args`), "utf8").trim().split("\n");
    expect(args(fork.id)).toEqual([...args(source.id), "--conversation", `${source.sessionId}-copy`]);
    expect(JSON.parse(readFileSync(join(bin, `${fork.id}.input`), "utf8"))).toMatchObject({ message: { content: "two" } });
    expect(t.controller.services.repos.agentRuns.get(source.id)?.sessionId).toBe(source.sessionId);
  });

  test("a chat that cannot be copied fails the fork and never continues the source", async () => {
    const source = await run({ agent: "antigravity", prompt: "one" });
    writeFileSync(join(bin, "agy.unforkable"), "");
    const fork = await run({ prompt: "two", fork: { runId: source.id } });
    rmSync(join(bin, "agy.unforkable"));
    expect(fork).toMatchObject({ state: "failed", sessionId: null });
    expect(fork.error).toContain("Could not copy the chat: this version of Antigravity cannot fork chats");
    expect(existsSync(join(bin, `${fork.id}.args`))).toBe(false);
  });

  test("a fork cancelled while its chat is copied stops the copying", async () => {
    const source = await run({ agent: "antigravity", prompt: "one" });
    writeFileSync(join(bin, "agy.stuck"), "");
    const started = await startRun({ prompt: "two", fork: { runId: source.id } });
    const cancelled = AgentRunSchema.parse((await t.json("DELETE", `/v1/agent/runs/${started.id}`)).body);
    rmSync(join(bin, "agy.stuck"));
    expect(cancelled).toMatchObject({ state: "cancelled", sessionId: null });
    expect(existsSync(join(bin, `${started.id}.args`))).toBe(false);
  });

  test("Cursor goes on in a copy of the chat's store under a new id", async () => {
    const meta = { agentId: "cursor-src", latestRootBlobId: "ab", name: "My chat", mode: "default" };
    const chats = join(cursorHome, "chats", createHash("md5").update(realpathSync(workspace)).digest("hex"));
    const stored = (id: string) => {
      const db = new Database(join(chats, id, "store.db"), { readwrite: true });
      const { value } = db.query<{ value: string }, []>("SELECT value FROM meta WHERE key = '0'").get()!;
      const blobs = db.query("SELECT id, data FROM blobs").all();
      db.close();
      return { meta: JSON.parse(Buffer.from(value, "hex").toString()), blobs };
    };
    mkdirSync(join(chats, "cursor-src"), { recursive: true });
    const live = new Database(join(chats, "cursor-src", "store.db"));
    live.exec("PRAGMA journal_mode = WAL; CREATE TABLE blobs (id TEXT PRIMARY KEY, data BLOB); CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)");
    live.query("INSERT INTO meta VALUES ('0', ?)").run(Buffer.from(JSON.stringify(meta)).toString("hex"));
    live.exec("INSERT INTO blobs VALUES ('ab', x'0102')");

    const source = await run({ agent: "cursor", prompt: "one", resumeSessionId: "cursor-src" });
    const fork = await run({ prompt: "two", fork: { runId: source.id } });
    live.close();
    expect(fork).toMatchObject({ state: "succeeded", agent: "cursor", forkedFromSessionId: "cursor-src" });
    expect(fork.sessionId).not.toBe("cursor-src");
    expect(argsOf(fork)).toEndWith(`--resume=${fork.sessionId}`);
    expect(stored(fork.sessionId!)).toEqual({ ...stored("cursor-src"), meta: { ...meta, agentId: fork.sessionId! } });
    expect(stored("cursor-src").meta).toEqual(meta);

    const gone = await run({ prompt: "two", fork: { sessionId: "cursor-gone" }, agent: "cursor" });
    expect(gone).toMatchObject({ state: "failed", error: "Could not copy the chat: Cursor no longer has it" });
  });
});
