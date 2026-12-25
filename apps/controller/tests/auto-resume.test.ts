import { afterAll, beforeAll, expect, test } from "bun:test";
import { chmodSync, existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AgentRunSchema, type AgentRun, type Issue, type Verdict } from "@tesseract/protocol";
import { makeTempDir, removeTempDirs, startTestController, waitFor, writeFiles, type TestController } from "./helpers";

const HOUR = 3_600_000;
let t: TestController;
let limited: string;

const FAKE = (flag: string) => `#!/usr/bin/env bash
[[ "\${1:-}" == "--version" ]] && { echo "9.9.9 (Claude Code)"; exit 0; }
IFS= read -r line
session="sess-$$"
prev=""
for arg in "$@"; do [[ "$prev" == "--resume" ]] && session="$arg"; prev="$arg"; done
echo '{"type":"system","subtype":"init","session_id":"'"$session"'","model":"claude-test"}'
[[ "$line" == *work* ]] && echo '{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"ls"}}]},"session_id":"'"$session"'"}'
if [[ -e "${flag}" ]]; then
  text="You've hit your 5-hour limit · resets in 1h"
  echo '{"type":"assistant","message":{"content":[{"type":"text","text":"'"$text"'"}]},"session_id":"'"$session"'"}'
  echo '{"type":"result","subtype":"success","is_error":true,"num_turns":1,"result":"'"$text"'","session_id":"'"$session"'"}'
else
  echo '{"type":"result","subtype":"success","is_error":false,"num_turns":1,"result":"Done","session_id":"'"$session"'"}'
fi
`;

const read = async (id: string) => AgentRunSchema.parse((await t.json("GET", `/v1/agent/runs/${id}`)).body);
const ended = (id: string) => waitFor(async () => { const run = await read(id); return run.state === "running" ? null : run; }, 10_000);
const next = (run: AgentRun) => waitFor(async () => (await t.json<AgentRun[]>("GET", "/v1/agent/runs")).body.find((other) => other.id !== run.id && other.resumedSessionId === run.sessionId && other.startedAt >= run.startedAt));
const enable = (id: string, enabled: boolean) => t.json<AgentRun>("POST", `/v1/agent/runs/${id}/auto-resume`, { enabled });
const pass = () => t.controller.services.agentRuns.resumeDue(Date.now() + 2 * HOUR);

async function hitLimit(prompt: string): Promise<AgentRun> {
  writeFileSync(limited, "");
  const { status, body } = await t.json<AgentRun>("POST", "/v1/agent/runs", { prompt, projectId: "app" });
  expect(status).toBe(201);
  const run = await ended(body.id);
  rmSync(limited);
  return run;
}

beforeAll(async () => {
  const workspace = makeTempDir("resume");
  writeFiles(workspace, { "projects/app/.keep": "" });
  const bin = makeTempDir("bin");
  limited = join(bin, "limited");
  writeFileSync(join(bin, "claude"), FAKE(limited));
  chmodSync(join(bin, "claude"), 0o755);
  t = await startTestController({ workspace, env: { TESSERACT_CLAUDE_BIN: join(bin, "claude") } });
});

afterAll(async () => {
  await t.stop();
  removeTempDirs();
});

test("a chat that hit a limit continues after the reset", async () => {
  const run = await hitLimit("work on it");
  expect(run.state).toBe("failed");
  expect(Date.parse(run.limitResetsAt!) - Date.now()).toBeGreaterThan(0.9 * HOUR);
  expect(run.autoResumeAt! > run.limitResetsAt!).toBe(true);

  t.controller.services.agentRuns.resumeDue();
  expect((await read(run.id)).autoResumeAt).toBe(run.autoResumeAt!);
  pass();
  const resumed = await next(run);
  expect(resumed.prompt).toContain("Continue where you left off");
  expect((await read(run.id)).autoResumeAt).toBeNull();
  expect((await ended(resumed.id)).state).toBe("succeeded");
  expect((await enable(run.id, true)).status).toBe(409);
});

test("a prompt the agent never got to is sent again", async () => {
  const run = await hitLimit("hello");
  pass();
  expect((await next(run)).prompt).toBe("hello");
});

test("waiting can be turned off and on, and ends with a reply or the archive", async () => {
  const run = await hitLimit("work");
  expect((await enable(run.id, false)).body.autoResumeAt).toBeNull();
  pass();
  expect((await enable(run.id, true)).body.autoResumeAt).toBe(run.autoResumeAt!);
  const reply = await t.json<AgentRun>("POST", "/v1/agent/runs", { prompt: "never mind", projectId: "app", resumeSessionId: run.sessionId });
  expect((await read(run.id)).autoResumeAt).toBeNull();
  expect((await ended(reply.body.id)).limitResetsAt).toBeNull();
  expect((await enable(reply.body.id, true)).status).toBe(409);

  const other = await hitLimit("work more");
  await t.json("POST", "/v1/agent/runs/archive", { ids: [other.id], archived: true });
  expect((await read(other.id)).autoResumeAt).toBeNull();
});

test("a run that cannot start again says why and stops waiting", async () => {
  const run = await hitLimit("work");
  const { agentRuns, repos } = { agentRuns: t.controller.services.agentRuns, repos: t.controller.services.repos };
  repos.agentRuns.save({ ...run, projectId: "gone" });
  agentRuns.resumeDue(Date.now() + 2 * HOUR);
  const after = await read(run.id);
  expect(after.autoResumeAt).toBeNull();
  expect(after.error).toContain("Could not continue by itself");
});

test("retrying a verdict takes its failed chat up again without waiting for the reset", async () => {
  const run = await hitLimit("work");
  await enable(run.id, false);
  const failed = (await t.json<Verdict>("POST", "/v1/verdicts", { name: "v", agentRunIds: [run.id] })).body;
  expect(failed).toMatchObject({ state: "failed", chats: [{ detail: run.error }] });
  const retried = await t.json<Verdict>("POST", `/v1/verdicts/${failed.id}/retry`);
  expect(retried).toMatchObject({ status: 200, body: { state: "watching", chats: [{ status: "running" }] } });
  const resumed = await ended(retried.body.chats[0]!.agentRunId);
  expect(resumed).toMatchObject({ state: "succeeded", resumedSessionId: run.sessionId });
  expect(resumed.prompt).toContain("stopped before it finished");
  expect((await t.json<Verdict>("GET", `/v1/verdicts/${failed.id}`)).body.state).toBe("done");
});

test("issues and verdicts wait along", async () => {
  writeFileSync(limited, "");
  const issue = (await t.json<Issue>("POST", "/v1/projects/app/issues", { title: "work", assignee: "claude" })).body;
  const run = await ended(issue.agentRunId!);
  const verdict = (await t.json<Verdict>("POST", "/v1/verdicts", { name: "v", agentRunIds: [run.id] })).body;
  expect(existsSync(limited)).toBe(true);
  rmSync(limited);
  expect((await t.json<Issue>("GET", `/v1/issues/${issue.id}`)).body).toMatchObject({ status: "in_progress", agentState: "running" });
  expect(verdict).toMatchObject({ state: "watching", chats: [{ status: "running" }] });

  pass();
  const resumed = await next(run);
  await ended(resumed.id);
  expect((await t.json<Issue>("GET", `/v1/issues/${issue.id}`)).body).toMatchObject({ status: "in_review", agentState: "succeeded", agentRunId: resumed.id });
  expect((await t.json<Verdict>("GET", `/v1/verdicts/${verdict.id}`)).body).toMatchObject({ state: "done", chats: [{ status: "succeeded" }] });
});
