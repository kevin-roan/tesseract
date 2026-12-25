import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { AgentRunDetailSchema, AgentRunSchema, AgentStreamMessageSchema, UploadSchema, type AgentRun, type AgentRunEvent, type AgentStreamMessage } from "@tesseract/protocol";
import { AgentStreamParser, summarizeToolInput } from "../src/services/agent-stream";
import { gatedArgv } from "../src/services/agent-runs";
import { claudeArgs } from "../src/services/claude-args";
import { installFakeClaude, labelledPid, makeTempDir, processGone, removeTempDirs, startTestController, waitFor, writeFiles, type TestController } from "./helpers";

const STREAM_ARGS = ["--input-format", "stream-json", "--permission-prompt-tool", "stdio", "--disallowedTools=EnterPlanMode,ExitPlanMode"];
const userMessage = (content: string) => `${JSON.stringify({ type: "user", message: { role: "user", content } })}\n`;

let t: TestController;

async function startRun(body: Record<string, unknown>): Promise<AgentRun> {
  const { status, body: run } = await t.json("POST", "/v1/agent/runs", body);
  if (status !== 201) throw new Error(`run failed to start: ${status} ${JSON.stringify(run)}`);
  return AgentRunSchema.parse(run);
}

beforeAll(async () => {
  const workspace = makeTempDir("agent");
  writeFiles(workspace, { "projects/app/.keep": "", "projects/morning-cat/.keep": "" });
  const claude = installFakeClaude(makeTempDir("bin"));
  t = await startTestController({ workspace, env: { TESSERACT_CLAUDE_BIN: claude, TESSERACT_CLAUDE_PERMISSION_MODE: "acceptEdits" } });
});

afterAll(async () => {
  await t.stop();
  removeTempDirs();
});

describe("headless runs", () => {
  test("streams mapped events and finishes with the result", async () => {
    const run = await startRun({ projectId: "app", prompt: "hello there" });
    expect(run).toMatchObject({ state: "running", projectId: "app", prompt: "hello there" });
    const socket = await t.socket(`/v1/agent/runs/${run.id}/stream`);
    const final = await socket.waitFor<AgentStreamMessage>((message) => message.type === "run" && message.run.state !== "running", 10_000);
    const messages = socket.messages.map((message) => AgentStreamMessageSchema.parse(message));
    const events = messages.flatMap((message) => (message.type === "event" ? [message.event] : []));

    expect(final.type === "run" && final.run).toMatchObject({
      state: "succeeded",
      sessionId: "sess-fake-123",
      usage: { inputTokens: 12, outputTokens: 340, cacheReadTokens: 5600, cacheWriteTokens: 78, totalTokens: 6030 },
      result: "All done",
      error: null,
    });
    expect(events.map((event) => event.seq)).toEqual(events.map((_, index) => index + 1));
    expect(events[0]).toMatchObject({ kind: "system", text: expect.stringContaining("model claude-test") });
    const args = events.find((event): event is Extract<AgentRunEvent, { kind: "text" }> => event.kind === "text" && event.text.startsWith("args:"));
    expect(args?.text).toBe("args: -p --output-format stream-json --input-format stream-json --permission-prompt-tool stdio --disallowedTools=EnterPlanMode,ExitPlanMode --verbose --permission-mode acceptEdits");
    expect(events).toContainEqual(expect.objectContaining({ kind: "text", text: "prompt length 11" }));
    expect(events).toContainEqual(expect.objectContaining({ kind: "tool_use", tool: "Bash", summary: "ls -la" }));
    expect(events).toContainEqual(expect.objectContaining({ kind: "tool_result", tool: "Bash", isError: false, summary: "file-a file-b" }));
    expect(events).toContainEqual(expect.objectContaining({ kind: "text", text: "split line" }));
    expect(events.at(-1)).toMatchObject({ kind: "system", text: "Run finished in 1.2 s, 2 turns, 6,030 tokens" });
    expect((await socket.closed).code).toBe(1000);

    const detail = AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${run.id}`)).body);
    expect(detail.events).toEqual(events);
    const replay = await t.socket(`/v1/agent/runs/${run.id}/stream`);
    await replay.waitFor<AgentStreamMessage>((message) => message.type === "run");
    expect(replay.messages.filter((message) => (message as AgentStreamMessage).type === "event")).toHaveLength(events.length);
  });

  test("resumes sessions and passes long prompts on stdin", async () => {
    const long = "x".repeat(150_000);
    const run = await startRun({ prompt: long, resumeSessionId: "sess-old" });
    const done = await waitFor(async () => {
      const detail = AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${run.id}`)).body);
      return detail.state === "running" ? null : detail;
    }, 10_000);
    expect(done.state).toBe("succeeded");
    const texts = done.events.flatMap((event) => (event.kind === "text" ? [event.text] : []));
    expect(texts).toContain("prompt length 150000");
    expect(texts.find((text) => text.startsWith("args:"))).toContain("--resume sess-old");
    expect(done.projectId).toBeNull();
  });

  test("a needs-me mark follows the chat and is cleared from any turn", async () => {
    const read = async (id: string) => AgentRunSchema.parse((await t.json("GET", `/v1/agent/runs/${id}`)).body);
    const finished = (id: string) => waitFor(async () => ((await read(id)).state === "running" ? null : read(id)), 10_000);
    const mark = (id: string, needsMe: unknown) => t.json<AgentRun>("POST", `/v1/agent/runs/${id}/needs-me`, { needsMe });

    expect((await startRun({ prompt: "plain" })).needsMe).toBe(false);
    const first = await startRun({ prompt: "check me", needsMe: true, resumeSessionId: "sess-marked" });
    expect(first.needsMe).toBe(true);
    expect((await finished(first.id)).needsMe).toBe(true);

    const second = await startRun({ prompt: "more", resumeSessionId: "sess-marked" });
    expect(second.needsMe).toBe(true);
    expect((await read(first.id)).needsMe).toBe(false);

    expect((await mark(first.id, false)).body).toMatchObject({ needsMe: false });
    expect((await read(second.id)).needsMe).toBe(false);
    expect((await finished(second.id)).needsMe).toBe(false);

    const listed = await mark(second.id, true);
    expect(listed.body.needsMe).toBe(true);
    expect((await mark(second.id, "yes")).status).toBe(400);
    expect((await mark("run_0123456789ab", true)).status).toBe(404);
  });

  test("autoTitle has Claude title new chats and rename them on follow-ups", async () => {
    const plain = await startRun({ prompt: "hello there" });
    expect(plain.title).toBeNull();

    const first = await startRun({ prompt: "make the sidebar nicer", autoTitle: true });
    const titled = await waitFor(async () => {
      const detail = AgentRunSchema.parse((await t.json("GET", `/v1/agent/runs/${first.id}`)).body);
      return detail.title && detail.state !== "running" ? detail : null;
    }, 10_000);
    expect(titled.title).toBe("Fake title for 22 chars");

    const followUp = await startRun({ prompt: "and the header", resumeSessionId: titled.sessionId!, autoTitle: true });
    expect(followUp.title).toBe("Fake title for 22 chars");
    const renamed = await waitFor(async () => {
      const detail = AgentRunSchema.parse((await t.json("GET", `/v1/agent/runs/${followUp.id}`)).body);
      return detail.title !== followUp.title && detail.state !== "running" ? detail : null;
    }, 10_000);
    expect(renamed.title).toMatch(/^Fake title for \d+ chars$/);

    const kept = await startRun({ prompt: "thanks", resumeSessionId: renamed.sessionId! });
    expect(kept.title).toBe(renamed.title);

    const untitled = await startRun({ prompt: "untitled please", autoTitle: true });
    await waitFor(async () => {
      const detail = AgentRunSchema.parse((await t.json("GET", `/v1/agent/runs/${untitled.id}`)).body);
      return detail.state === "running" ? null : detail;
    }, 10_000);
    await Bun.sleep(200);
    expect(AgentRunSchema.parse((await t.json("GET", `/v1/agent/runs/${untitled.id}`)).body).title).toBeNull();
  });

  test("runs in a confidential project, resumed or not, get the confidential system prompt", async () => {
    t.controller.services.projects.markConfidential("morning-cat");
    for (const extra of [{}, { resumeSessionId: "sess-old" }]) {
      const run = await startRun({ projectId: "morning-cat", prompt: "hello", ...extra });
      const done = await waitFor(async () => {
        const detail = AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${run.id}`)).body);
        return detail.state === "running" ? null : detail;
      }, 10_000);
      const args = done.events.flatMap((event) => (event.kind === "text" && event.text.startsWith("args:") ? [event.text] : []))[0];
      expect(args).toContain("--append-system-prompt CONFIDENTIALITY MODE: this project is highly confidential. Refer to it only as morning-cat.");
      expect(args).toContain("--strict-mcp-config");
      expect(args).toContain("PreToolUse");
      expect(args).toContain("guard' '--as' 'morning-cat'");
    }
  });

  test("prompts that look like CLI options or subcommands are never parsed as arguments", async () => {
    for (const prompt of ["--mcp-config=/tmp/evil.json", "install"]) {
      const run = await startRun({ prompt });
      const done = await waitFor(async () => {
        const detail = AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${run.id}`)).body);
        return detail.state === "running" ? null : detail;
      }, 10_000);
      expect(done.state).toBe("succeeded");
      const texts = done.events.flatMap((event) => (event.kind === "text" ? [event.text] : []));
      expect(texts).toContain(`prompt length ${prompt.length}`);
      expect(texts.find((text) => text.startsWith("args:"))).not.toContain(prompt);
    }
  });

  test("rejects resume ids that could be parsed as options", async () => {
    for (const resumeSessionId of ["--dangerously-skip-permissions", "-x", "a b", "id;rm"]) {
      const { status, body } = await t.json<{ error: { code: string } }>("POST", "/v1/agent/runs", { prompt: "hi", resumeSessionId });
      expect(status).toBe(400);
      expect(body.error.code).toBe("bad_request");
    }
  });

  describe("questions", () => {
    const load = async (id: string) => AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${id}`)).body);
    const asked = (id: string) => waitFor(async () => (await load(id)).pendingQuestion ?? null, 10_000);
    const ended = (id: string) =>
      waitFor(async () => {
        const detail = await load(id);
        return detail.state === "running" ? null : detail;
      }, 10_000);
    const reply = (detail: { events: AgentRunEvent[] }) => detail.events.flatMap((event) => (event.kind === "text" && event.text.startsWith("reply:") ? [event.text] : []))[0];
    const answer = (id: string, body: unknown) => t.json("POST", `/v1/agent/runs/${id}/answer`, body);

    test("wait for the user, reach the inbox and pass the answers to Claude", async () => {
      const run = await startRun({ prompt: "ask me" });
      const question = await asked(run.id);
      expect(question.questions.map((item) => item.header)).toEqual(["Project", "Languages"]);
      expect(question.questions[0]!.options[1]).toEqual({ label: "Systems", description: "" });
      const attention = () => t.controller.services.inbox.list({ unread: "1" }).items.filter((item) => item.agentRunId === run.id && item.kind === "needs_input");
      expect(attention()).toMatchObject([{ title: "Claude has a question", body: "Which project? Which languages?" }]);

      expect((await answer(run.id, { questionId: question.id, answers: [["Web apps"]] })).status).toBe(400);
      expect((await answer(run.id, { questionId: question.id, answers: [["Web apps", "Systems"], ["Go"]] })).status).toBe(400);
      expect((await answer(run.id, { questionId: "other", answers: null })).status).toBe(409);

      const accepted = await answer(run.id, { questionId: question.id, answers: [["Games"], ["Go", "Rust"]] });
      expect(accepted.status).toBe(200);
      expect(AgentRunSchema.parse(accepted.body).pendingQuestion).toBeNull();
      expect(attention()).toEqual([]);
      expect((await answer(run.id, { questionId: question.id, answers: null })).status).toBe(409);

      const done = await ended(run.id);
      expect(done).toMatchObject({ state: "succeeded", result: "Thanks", pendingQuestion: null });
      expect(reply(done)).toContain("'answers':{'Which project?':'Games','Which languages?':'Go, Rust'}");
    });

    test("can be skipped", async () => {
      const run = await startRun({ prompt: "ask me" });
      const question = await asked(run.id);
      expect((await answer(run.id, { questionId: question.id, answers: null })).status).toBe(200);
      const done = await ended(run.id);
      expect(done.state).toBe("succeeded");
      expect(reply(done)).toContain("The user skipped the question");
    });

    test("go away when the run is cancelled", async () => {
      const run = await startRun({ prompt: "ask me" });
      await asked(run.id);
      const { body } = await t.json("DELETE", `/v1/agent/runs/${run.id}`);
      expect(AgentRunSchema.parse(body)).toMatchObject({ state: "cancelled", pendingQuestion: null });
    });

    test("other tools that need permission are refused instead of waiting", async () => {
      const done = await ended((await startRun({ prompt: "write it" })).id);
      expect(done.pendingQuestion).toBeNull();
      expect(reply(done)).toContain("Claude requested permissions to use Write");
    });

    test("unattended runs cannot ask", () => {
      expect(claudeArgs("x", "plan", { unattended: true }).argv).toContain("--disallowedTools=EnterPlanMode,ExitPlanMode,AskUserQuestion");
    });
  });

  test("cancel kills the run", async () => {
    const run = await startRun({ projectId: "app", prompt: "slow please" });
    await waitFor(async () => AgentRunSchema.parse((await t.json("GET", `/v1/agent/runs/${run.id}`)).body).sessionId);
    const started = Date.now();
    const { status, body } = await t.json("DELETE", `/v1/agent/runs/${run.id}`);
    expect(status).toBe(200);
    expect(AgentRunSchema.parse(body).state).toBe("cancelled");
    expect(Date.now() - started).toBeLessThan(3_000);
  });

  test("a run without a result fails with stderr", async () => {
    const run = await startRun({ prompt: "fail now" });
    const done = await waitFor(async () => {
      const current = AgentRunSchema.parse((await t.json("GET", `/v1/agent/runs/${run.id}`)).body);
      return current.state === "running" ? null : current;
    }, 10_000);
    expect(done.state).toBe("failed");
    expect(done.error).toContain("boom: simulated failure");
  });

  test("processes a finished run leaves behind are stopped", async () => {
    const run = await startRun({ prompt: "leak a server" });
    const done = await waitFor(async () => {
      const current = AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${run.id}`)).body);
      return current.state === "running" ? null : current;
    }, 10_000);
    expect(done).toMatchObject({ state: "succeeded", result: "Started a server" });
    const texts = done.events.flatMap((event) => (event.kind === "text" || event.kind === "system" ? [event.text] : []));
    expect(processGone(labelledPid(texts.join("\n"), "leftover"))).toBe(true);
    expect(texts).toContainEqual(expect.stringMatching(/^Stopping 1 process left running in the process group: sleep \(\d+\)$/));
  });

  test("a run ends once Claude answers, even while claude waits on a background shell", async () => {
    const run = await startRun({ prompt: "linger with a dev server" });
    const done = await waitFor(async () => {
      const current = AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${run.id}`)).body);
      return current.state === "running" ? null : current;
    }, 10_000);
    expect(done).toMatchObject({ state: "succeeded", result: "Server started", sessionId: "sess-fake-123" });

    const shells = await t.json<{ id: string; running: boolean }[]>("GET", `/v1/agent/runs/${run.id}/shells`);
    expect(shells.body).toEqual([expect.objectContaining({ id: "bgserver1", running: true })]);
    // A follow-up in the same chat is a new run; it still sees the shell the earlier turn left running.
    const next = await startRun({ prompt: "hello again", resumeSessionId: "sess-fake-123" });
    const nextShells = await t.json<{ id: string }[]>("GET", `/v1/agent/runs/${next.id}/shells`);
    expect(nextShells.body.map((shell) => shell.id)).toContain("bgserver1");
    expect((await t.json("GET", `/v1/agent/runs/${run.id}/shells/bgserver1/log`)).status).toBe(200);
  });

  test("a run waits for its background agents and the turn they start", async () => {
    const run = await startRun({ prompt: "agents build it" });
    const done = await waitFor(async () => {
      const current = AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${run.id}`)).body);
      return current.state === "running" ? null : current;
    }, 10_000);
    expect(done).toMatchObject({ state: "succeeded", result: "The build is done" });
    expect(done.events).toContainEqual(expect.objectContaining({ kind: "system", text: "Background agent finished: Build the app" }));
    expect(done.events).toContainEqual(expect.objectContaining({ kind: "text", text: "the build is done" }));
  });

  test("a result followed by a new turn is not the run's answer", async () => {
    const run = await startRun({ prompt: "notice then answer" });
    const done = await waitFor(async () => {
      const current = AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${run.id}`)).body);
      return current.state === "running" ? null : current;
    }, 10_000);
    expect(done).toMatchObject({ state: "succeeded", result: "The real answer" });
    expect(done.events).toContainEqual(expect.objectContaining({ kind: "text", text: "the real answer" }));
  });

  test("mode picks the permission mode and attachments are listed on stdin", async () => {
    const upload = async (name: string, mimeType: string) =>
      UploadSchema.parse((await t.json("POST", "/v1/uploads", { name, mimeType, data: Buffer.from("bytes").toString("base64") })).body);
    const image = await upload("shot.png", "image/png");
    const voice = await upload("note.m4a", "audio/mp4");
    const prompt = "what is on the screen?";
    const run = await startRun({ prompt, mode: "plan", model: "sonnet", attachmentIds: [image.id, voice.id] });
    expect(run).toMatchObject({ mode: "plan", model: "sonnet", attachments: [image, voice] });
    const done = await waitFor(async () => {
      const detail = AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${run.id}`)).body);
      return detail.state === "running" ? null : detail;
    }, 10_000);
    expect(done).toMatchObject({ state: "succeeded", mode: "plan", model: "sonnet", attachments: [image, voice] });
    const texts = done.events.flatMap((event) => (event.kind === "text" ? [event.text] : []));
    const uploadsDir = join(t.workspace, ".tesseract", "uploads");
    expect(texts.find((text) => text.startsWith("args:"))).toBe(`args: -p --output-format stream-json --input-format stream-json --permission-prompt-tool stdio --disallowedTools=EnterPlanMode,ExitPlanMode --verbose --permission-mode plan --model sonnet --add-dir ${uploadsDir}`);
    const stdin = `${prompt}\n\nAttached files (read them with the Read tool):\n- ${image.path} (image/png)`;
    expect(texts).toContain(`prompt length ${stdin.length}`);

    const voiceOnly = await startRun({ prompt, attachmentIds: [voice.id] });
    expect(voiceOnly).toMatchObject({ mode: null, model: null, attachments: [voice] });
    const voiceDone = await waitFor(async () => {
      const detail = AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${voiceOnly.id}`)).body);
      return detail.state === "running" ? null : detail;
    }, 10_000);
    const voiceTexts = voiceDone.events.flatMap((event) => (event.kind === "text" ? [event.text] : []));
    expect(voiceTexts.find((text) => text.startsWith("args:"))).toBe("args: -p --output-format stream-json --input-format stream-json --permission-prompt-tool stdio --disallowedTools=EnterPlanMode,ExitPlanMode --verbose --permission-mode acceptEdits");
    expect(voiceTexts).toContain(`prompt length ${prompt.length}`);
  });

  test("unknown attachments, modes and models are refused before Claude starts", async () => {
    const missing = await t.json<{ error: { code: string } }>("POST", "/v1/agent/runs", { prompt: "hi", attachmentIds: ["upl_missing0000"] });
    expect(missing.status).toBe(404);
    const badMode = await t.json<{ error: { code: string } }>("POST", "/v1/agent/runs", { prompt: "hi", mode: "default" });
    expect(badMode.status).toBe(400);
    const badModel = await t.json<{ error: { code: string } }>("POST", "/v1/agent/runs", { prompt: "hi", model: "--dangerously-skip-permissions" });
    expect(badModel.status).toBe(400);
  });

  test("lists runs and filters by project", async () => {
    const all = (await t.json<AgentRun[]>("GET", "/v1/agent/runs")).body;
    expect(all.length).toBeGreaterThanOrEqual(4);
    const app = (await t.json<AgentRun[]>("GET", "/v1/agent/runs?projectId=app")).body;
    expect(app.every((run) => run.projectId === "app")).toBe(true);
  });

  test("is unavailable without Claude Code", async () => {
    const other = await startTestController();
    try {
      const { status, body } = await other.json<{ error: { code: string } }>("POST", "/v1/agent/runs", { prompt: "hi" });
      expect(status).toBe(503);
      expect(body.error.code).toBe("unavailable");
    } finally {
      await other.stop();
    }
  });
});

describe("stream-json parser", () => {
  test("ignores noise and maps results", () => {
    const parser = new AgentStreamParser();
    expect(parser.parseLine("")).toBeNull();
    expect(parser.parseLine("{broken")).toBeNull();
    expect(parser.parseLine('{"type":"stream_event","event":{}}')).toBeNull();
    const failure = parser.parseLine('{"type":"result","subtype":"error_max_turns","is_error":true,"usage":{"input_tokens":7,"output_tokens":5}}');
    expect(failure?.result).toEqual({
      isError: true,
      result: null,
      usage: { inputTokens: 7, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 12 },
      subtype: "error_max_turns",
    });
  });

  test("counts background agents but not background shells", () => {
    const parser = new AgentStreamParser();
    const started = parser.parseLine(JSON.stringify({ type: "system", subtype: "task_started", task_id: "a1", description: "Build", task_type: "local_agent", is_backgrounded: true }));
    expect(started?.events).toEqual([]);
    const tasks = [{ task_id: "a1", task_type: "local_agent" }, { task_id: "b1", task_type: "local_bash" }];
    expect(parser.parseLine(JSON.stringify({ type: "system", subtype: "background_tasks_changed", tasks }))?.backgroundAgents).toBe(1);
    // A shell the agent ran is not reported as the agent.
    expect(parser.parseLine(JSON.stringify({ type: "system", subtype: "task_notification", task_id: "b2", status: "completed" }))?.events).toEqual([]);
    expect(parser.parseLine(JSON.stringify({ type: "system", subtype: "task_notification", task_id: "a1", status: "failed" }))?.events).toEqual([{ kind: "system", text: "Background agent failed: Build" }]);
    expect(parser.parseLine(JSON.stringify({ type: "system", subtype: "background_tasks_changed", tasks: [] }))?.backgroundAgents).toBe(0);
  });

  test("summarizes tool input", () => {
    expect(summarizeToolInput("Read", { file_path: "/workspace/a.ts" })).toBe("/workspace/a.ts");
    expect(summarizeToolInput("TodoWrite", { todos: [1, 2, 3] })).toBe("3 todos");
    expect(summarizeToolInput("Custom", { a: 1 })).toBe('{"a":1}');
    expect(summarizeToolInput("Bash", { command: `echo ${"y".repeat(300)}` }).length).toBe(200);
  });

  test("builds the claude command line with the prompt on stdin only", () => {
    expect(claudeArgs("--version", "bypassPermissions")).toEqual({
      argv: ["-p", "--output-format", "stream-json", ...STREAM_ARGS, "--verbose", "--permission-mode", "bypassPermissions"],
      stdin: userMessage("--version"),
    });
    const long = claudeArgs("z".repeat(200_000), "plan", { resumeSessionId: "abc" });
    expect(long.argv).toEqual(["-p", "--output-format", "stream-json", ...STREAM_ARGS, "--verbose", "--permission-mode", "plan", "--resume", "abc"]);
    expect(long.stdin).toBe(userMessage("z".repeat(200_000)));
    expect(claudeArgs("hi", "plan", { model: "opus", resumeSessionId: "abc" }).argv).toEqual([
      "-p", "--output-format", "stream-json", ...STREAM_ARGS, "--verbose", "--permission-mode", "plan", "--model", "opus", "--resume", "abc",
    ]);
    expect(claudeArgs("hi", "plan", { model: "opus", effort: "xhigh" }).argv.slice(-4)).toEqual(["--model", "opus", "--effort", "xhigh"]);
  });
});

describe("gated start", () => {
  // Claude Code drops stdin it has not seen within 3s: the agent must not start before its prompt is ready.
  test("the agent starts on the first line, keeps its pid and reads the rest as its prompt", async () => {
    const proc = Bun.spawn(gatedArgv(["/bin/sh", "-c", 'echo "$$"; cat']), { stdin: "pipe", stdout: "pipe" });
    await Bun.sleep(100);
    proc.stdin.write("\n--not-an-option\n  second line");
    void proc.stdin.end();
    expect(await new Response(proc.stdout).text()).toBe(`${proc.pid}\n--not-an-option\n  second line`);
  });
});
