import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AgentRun, BrainContext, BrainContextDetail } from "@tesseract/protocol";
import { editedFilesOf, historyFromTranscript, renderHistory } from "../src/services/brain-source";
import { contentSummary, parseBrainReply } from "../src/services/brain-text";
import { claudeArgs } from "../src/services/claude-args";
import { installFakeClaude, installFixture, makeTempDir, removeTempDirs, startTestController, waitFor, type TestController } from "./helpers";

const edit = (path: string) => JSON.stringify({ type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", name: "Edit", input: { file_path: path } }] } });

describe("brain text", () => {
  test("splits the agent's file into title, summary and text", () => {
    expect(parseBrainReply("Title: Login flow\nSummary: Signing in.\n\n## State\nDone")).toEqual({ title: "Login flow", summary: "Signing in.", content: "## State\nDone" });
    expect(parseBrainReply("```markdown\n**Title:** Login flow\n**Summary:** Signing in.\n\nText\n```")).toEqual({ title: "Login flow", summary: "Signing in.", content: "Text" });
    expect(parseBrainReply("## State\n- **Done**")).toEqual({ title: null, summary: "Done", content: "## State\n- **Done**" });
    expect(parseBrainReply("Title: Only a title")).toBeNull();
    expect(contentSummary("# Heading")).toBe("");
  });

  test("keeps the start and the end of a long chat, without its tool calls", () => {
    const entries = [
      { kind: "user" as const, text: "first" },
      { kind: "tool" as const, text: "Bash: ls" },
      ...Array.from({ length: 40 }, (_, index) => ({ kind: "assistant" as const, text: `reply ${index} ${"x".repeat(40)}` })),
      { kind: "user" as const, text: "last" },
    ];
    expect(renderHistory(entries)).toContain("- Bash: ls");
    const short = renderHistory(entries, 600);
    expect(short.length).toBeLessThan(660);
    expect(short).toStartWith("User: first");
    expect(short).toEndWith("User: last");
    expect(short).toContain("left out");
    expect(short).not.toContain("Bash");
  });

  test("lists the files a transcript and its subagents edited", async () => {
    expect(editedFilesOf(edit("/p/a.ts"))).toEqual(["/p/a.ts"]);
    expect(editedFilesOf("not json tool_use")).toEqual([]);
    const dir = makeTempDir("brain-transcript");
    mkdirSync(join(dir, "s1", "subagents"), { recursive: true });
    const typed = JSON.stringify({ type: "user", message: { role: "user", content: [{ type: "text", text: "<tesseract-brain>\nold\n</tesseract-brain>" }, { type: "text", text: "fix it" }] } });
    writeFileSync(join(dir, "s1.jsonl"), `${typed}\n${edit("/p/a.ts")}\n`);
    writeFileSync(join(dir, "s1", "subagents", "agent.jsonl"), `${edit("/p/b.ts")}\n`);
    expect(await historyFromTranscript(join(dir, "s1.jsonl"))).toEqual({
      entries: [{ kind: "user", text: "fix it" }, { kind: "tool", text: "Edit: /p/a.ts" }],
      editedFiles: ["/p/a.ts", "/p/b.ts"],
    });
  });

  test("goes to Claude as a block of its own", () => {
    expect(JSON.parse(claudeArgs("hi", "plan", { context: "notes" }).stdin).message.content).toEqual([{ type: "text", text: "notes" }, { type: "text", text: "hi" }]);
  });
});

describe("brain", () => {
  let t: TestController;
  const start = (body: object) => t.json<AgentRun>("POST", "/v1/agent/runs", body);
  const finishedRun = async (body: object) => {
    const { id } = (await start(body)).body;
    return waitFor(async () => {
      const run = (await t.json<AgentRun>("GET", `/v1/agent/runs/${id}`)).body;
      return run.state === "running" ? null : run;
    }, 10_000);
  };
  const create = (body: object) => t.json<BrainContext>("POST", "/v1/brain", body);
  const get = async (id: string) => (await t.json<BrainContextDetail>("GET", `/v1/brain/${id}`)).body;
  const settled = (id: string) =>
    waitFor(async () => {
      const context = await get(id);
      return context.state === "writing" ? null : context;
    }, 10_000);

  beforeAll(async () => {
    const bin = makeTempDir("brain-bin");
    t = await startTestController({
      env: { TESSERACT_CLAUDE_BIN: installFakeClaude(bin), TESSERACT_CODEX_BIN: installFixture(bin, "fake-codex.sh", "fake-codex") },
    });
  });
  afterAll(async () => {
    await t.stop();
    removeTempDirs();
  });

  test("saves, edits and deletes a context written by hand", async () => {
    const made = await create({ title: "Website", content: "# Notes\nThe landing page" });
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({ projectId: null, summary: "The landing page", state: "ready", sourceSessionId: null });
    const { path, content } = await get(made.body.id);
    expect(content).toBe("# Notes\nThe landing page");
    expect(readFileSync(path, "utf8")).toBe(`${content}\n`);

    const edited = await t.json<BrainContextDetail>("PATCH", `/v1/brain/${made.body.id}`, { title: "Site", content: "New text" });
    expect(edited.body).toMatchObject({ title: "Site", content: "New text", summary: "New text", characters: 8 });
    expect((await t.json("PATCH", `/v1/brain/${made.body.id}`, {})).status).toBe(400);
    expect((await t.json("POST", `/v1/brain/${made.body.id}/refresh`, {})).status).toBe(409);
    expect((await t.json<BrainContext[]>("GET", "/v1/brain")).body.map(({ id }) => id)).toContain(made.body.id);

    expect((await t.json("DELETE", `/v1/brain/${made.body.id}`)).status).toBe(200);
    expect(existsSync(path)).toBe(false);
    expect((await t.json("GET", `/v1/brain/${made.body.id}`)).status).toBe(404);
  });

  test("summarizes a chat, updates the summary and keeps the title", async () => {
    const run = await finishedRun({ prompt: "hello" });
    const made = await create({ from: { runId: run.id } });
    expect(made.body).toMatchObject({ state: "writing", title: "hello", characters: 0, sourceRunId: run.id });
    const written = await settled(made.body.id);
    expect(written).toMatchObject({ state: "ready", title: "Login flow", summary: "The login flow of the mobile app.", content: "## Working on\nThe login flow." });

    expect((await t.json("POST", `/v1/brain/${written.id}/refresh`, {})).status).toBe(202);
    expect(await settled(written.id)).toMatchObject({ title: "Login flow", summary: "Updated notes.", content: "## Working on\nThe login flow, second version." });

    const named = await create({ from: { sessionId: run.sessionId }, title: "Mine" });
    expect(await settled(named.body.id)).toMatchObject({ title: "Mine", state: "ready" });
  });

  test("says when a chat could not be summarized", async () => {
    const run = await finishedRun({ prompt: "forgetful" });
    const made = await create({ from: { runId: run.id } });
    expect(await settled(made.body.id)).toMatchObject({ state: "failed", content: "", error: expect.stringContaining("could not summarize") });
    expect((await start({ prompt: "hi", brainContextIds: [made.body.id] })).status).toBe(409);
    expect((await create({ from: { runId: "run_missing" } })).status).toBe(404);
    expect((await create({ from: { sessionId: "missing" } })).status).toBe(404);
  });

  test("gives the agent the context and leaves the prompt as typed", async () => {
    const { body: context } = await create({ title: "Website", content: "The landing page" });
    const run = await finishedRun({ prompt: "hello", brainContextIds: [context.id, context.id] });
    expect(run).toMatchObject({ prompt: "hello", state: "succeeded", brainContexts: [{ id: context.id, title: "Website" }] });

    expect((await t.json("PATCH", "/v1/providers/codex", { enabled: true })).status).toBe(200);
    const codex = await finishedRun({ prompt: "hello", agent: "codex", brainContextIds: [context.id] });
    expect(codex).toMatchObject({ prompt: "hello", brainContexts: [{ id: context.id, title: "Website" }] });
    expect((await start({ prompt: "hi", brainContextIds: ["brn_missing"] })).status).toBe(404);
  });

  test("keeps a confidential project's context in it", async () => {
    mkdirSync(join(t.config.projectsDir, "app"), { recursive: true });
    const { body: context } = await create({ title: "Secret", content: "Text", projectId: "app" });
    t.controller.services.repos.markConfidential("app", new Date().toISOString());
    expect((await start({ prompt: "hi", brainContextIds: [context.id] })).status).toBe(409);
    expect((await t.json("PATCH", `/v1/brain/${context.id}`, { projectId: null })).status).toBe(409);
    expect((await finishedRun({ prompt: "hi", projectId: "app", brainContextIds: [context.id] })).state).toBe("succeeded");
  });

  test("drops a summary that was cut off by a restart", async () => {
    const { body: context } = await create({ title: "Website", content: "The landing page" });
    t.controller.services.repos.brainContexts.save({ ...context, state: "writing" });
    t.controller.services.brain.reconcile();
    expect(await get(context.id)).toMatchObject({ state: "ready", error: expect.stringContaining("restarted") });
  });
});
