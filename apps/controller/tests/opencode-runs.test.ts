import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { AgentRunDetailSchema, AgentRunSchema, OpencodeModelListSchema, type AgentRun, type AgentRunDetail } from "@tesseract/protocol";
import { installFixture, makeTempDir, removeTempDirs, startTestController, waitFor, writeFiles, type TestController } from "./helpers";

let t: TestController;

async function startRun(body: Record<string, unknown>): Promise<AgentRun> {
  const { status, body: run } = await t.json("POST", "/v1/agent/runs", body);
  if (status !== 201) throw new Error(`run failed to start: ${status} ${JSON.stringify(run)}`);
  return AgentRunSchema.parse(run);
}

async function finished(id: string): Promise<AgentRunDetail> {
  return waitFor(async () => {
    const detail = AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${id}`)).body);
    return detail.state === "running" ? null : detail;
  }, 10_000);
}

const texts = (run: AgentRunDetail) => run.events.flatMap((event) => (event.kind === "text" ? [event.text] : []));

beforeAll(async () => {
  const workspace = makeTempDir("opencode");
  writeFiles(workspace, { "projects/app/.keep": "", "projects/secret/.keep": "" });
  const opencode = installFixture(makeTempDir("bin"), "fake-opencode.sh", "fake-opencode");
  t = await startTestController({ workspace, env: { TESSERACT_OPENCODE_BIN: opencode } });
});

afterAll(async () => {
  await t.stop();
  removeTempDirs();
});

describe("opencode runs", () => {
  test("runs opencode in the project and settles with its last reply and tokens", async () => {
    const run = await startRun({ agent: "opencode", projectId: "app", prompt: "hello there", model: "opencode/big-pickle" });
    expect(run).toMatchObject({ agent: "opencode", model: "opencode/big-pickle", claudeAccountId: null, mode: "bypassPermissions" });
    const done = await finished(run.id);
    expect(done).toMatchObject({
      state: "succeeded",
      sessionId: "ses_fake123",
      result: "prompt length 11",
      usage: { inputTokens: 105, outputTokens: 15, cacheReadTokens: 80, cacheWriteTokens: 0, totalTokens: 200 },
    });
    expect(texts(done)).toContainEqual(expect.stringMatching(/^args: run --format json --auto --model opencode\/big-pickle$/));
    expect(done.events).toContainEqual(expect.objectContaining({ kind: "tool_result", tool: "bash", summary: "a b" }));
    expect(done.events.at(-1)).toMatchObject({ kind: "system", text: "Run finished, 2 steps, 200 tokens" });
  });

  test("autoTitle has the chat's own provider title it", async () => {
    const run = await startRun({ agent: "opencode", prompt: "name me", autoTitle: true });
    const title = await waitFor(async () => AgentRunSchema.parse((await t.json("GET", `/v1/agent/runs/${run.id}`)).body).title, 10_000);
    expect(title).toBe("Fake OpenCode title");
    await finished(run.id);
  });

  test("follow-ups continue the opencode session", async () => {
    const done = await finished((await startRun({ agent: "opencode", prompt: "more", mode: "plan", resumeSessionId: "ses_older" })).id);
    expect(done).toMatchObject({ state: "succeeded", sessionId: "ses_older", resumedSessionId: "ses_older" });
    expect(texts(done)[0]).toMatch(/^args: run --format json --agent plan --session ses_older$/);
  });

  test("runs a model at an effort level, which needs a model", async () => {
    const run = await startRun({ agent: "opencode", prompt: "think", model: "anthropic/claude-sonnet-4-5", effort: "high" });
    expect(run).toMatchObject({ model: "anthropic/claude-sonnet-4-5", effort: "high" });
    const done = await finished(run.id);
    expect(done.effort).toBe("high");
    expect(texts(done)[0]).toMatch(/--model anthropic\/claude-sonnet-4-5#high$/);
    expect((await t.json("POST", "/v1/agent/runs", { agent: "opencode", prompt: "x", effort: "high" })).status).toBe(400);
  });

  test("an error event fails the run", async () => {
    const done = await finished((await startRun({ agent: "opencode", prompt: "fail please" })).id);
    expect(done).toMatchObject({ state: "failed", error: "Model not found" });
  });

  test("refuses Claude models, and confidential projects", async () => {
    expect((await t.json("POST", "/v1/agent/runs", { agent: "opencode", prompt: "x", model: "opus" })).status).toBe(400);
    t.controller.services.projects.markConfidential("secret");
    expect((await t.json("POST", "/v1/agent/runs", { agent: "opencode", projectId: "secret", prompt: "x" })).status).toBe(400);
  });

  test("lists opencode's models and their effort levels", async () => {
    const list = OpencodeModelListSchema.parse((await t.json("GET", "/v1/opencode/models")).body);
    expect(list).toEqual({ available: true, models: ["opencode/big-pickle", "anthropic/claude-sonnet-4-5"], efforts: { "anthropic/claude-sonnet-4-5": ["low", "high"] } });
  });
});
