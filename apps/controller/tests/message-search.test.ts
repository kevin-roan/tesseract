import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { AgentRunSchema, AgentRunSearchSchema, restPaths, type AgentRun } from "@tesseract/protocol";
import { excerptAround } from "../src/services/message-search";
import { installFakeClaude, makeTempDir, removeTempDirs, startTestController, waitFor, type TestController } from "./helpers";

let t: TestController;

async function finishedRun(prompt: string): Promise<AgentRun> {
  const run = AgentRunSchema.parse((await t.json("POST", restPaths.agentRuns(), { prompt })).body);
  return waitFor(async () => {
    const current = AgentRunSchema.parse((await t.json("GET", restPaths.agentRun(run.id))).body);
    return current.state === "running" ? null : current;
  }, 10_000);
}

const search = async (q: string, limit?: number) =>
  AgentRunSearchSchema.parse((await t.json("GET", restPaths.agentRunSearch({ q, ...(limit ? { limit } : {}) }))).body).matches;

/** Fake runs share a session id; give each its own chat unless told otherwise. */
const setSession = (run: AgentRun, session: string) =>
  t.controller.services.db.query("UPDATE agent_runs SET session_id = ?, resumed_session_id = NULL WHERE id = ?").run(session, run.id);

const addEvent = (run: AgentRun, kind: string, text: string, seq: number) =>
  t.controller.services.db
    .query("INSERT INTO agent_run_events (run_id, seq, event) VALUES (?, ?, ?)")
    .run(run.id, seq, JSON.stringify({ kind, seq, ts: run.startedAt, text }));

beforeAll(async () => {
  t = await startTestController({ env: { TESSERACT_CLAUDE_BIN: installFakeClaude(makeTempDir("bin")) } });
});

afterAll(async () => {
  await t.stop();
  removeTempDirs();
});

describe("message search", () => {
  test("finds chats by the words in their prompts and replies", async () => {
    const first = await finishedRun("Rotate the Certificate");
    const followUp = await finishedRun("thanks");
    const other = await finishedRun("unrelated question");
    setSession(first, "s_first");
    setSession(followUp, "s_first");
    setSession(other, "s_other");
    addEvent(other, "text", "The certificate\nis 100% valid", 901);
    addEvent(other, "thinking", "a secret walrus", 902);

    const both = await search("CERTIFICATE");
    expect(both.map((match) => match.run.id)).toEqual([other.id, followUp.id]);
    expect(both.map((match) => match.excerpt)).toEqual(["The certificate is 100% valid", "Rotate the Certificate"]);
    expect(await search("certificate", 1)).toHaveLength(1);
    expect((await search("valid certificate")).map((match) => match.run.id)).toEqual([other.id]);
    expect((await search("100%")).map((match) => match.run.id)).toEqual([other.id]);
    expect(await search("cert_ficate")).toEqual([]);
    expect(await search("walrus")).toEqual([]);

    await t.json("POST", restPaths.agentRunsArchive(), { ids: [other.id], archived: true });
    expect((await search("certificate")).map((match) => match.run.id)).toEqual([followUp.id]);
  });

  test("rejects a query that is too short", async () => {
    expect((await t.json("GET", restPaths.agentRunSearch({ q: "a" }))).status).toBe(400);
  });

  test("cuts the excerpt around the match", () => {
    const excerpt = excerptAround(`${"before ".repeat(50)}needle ${"after ".repeat(80)}`, ["needle"]);
    expect(excerpt.startsWith("…before")).toBe(true);
    expect(excerpt).toContain("needle");
    expect(excerpt.endsWith("…")).toBe(true);
    expect(excerpt.length).toBeLessThanOrEqual(202);
  });
});
