import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { effortFitsAgent, modelFitsAgent } from "@tesseract/protocol";
import { installDirs, pathWith, resolveBinary } from "../../src/services/providers/binary";
import { CLAUDE_MODELS } from "../../src/services/providers/claude-models";
import { AGENT_DRIVERS } from "../../src/services/providers/drivers";
import { AntigravityStreamParser, parseAntigravityModels } from "../../src/services/providers/drivers/antigravity";
import { parseClaudeAuth } from "../../src/services/providers/drivers/claude";
import { CodexStreamParser, parseCodexAuth } from "../../src/services/providers/drivers/codex";
import { CursorStreamParser, parseCursorAuth, parseCursorModels } from "../../src/services/providers/drivers/cursor";
import type { DriverRun, StreamParser } from "../../src/services/providers/types";
import { installFixture, makeTempDir, removeTempDirs } from "../helpers";

const read = (parser: StreamParser, lines: readonly unknown[]) => lines.flatMap((line) => parser.parseLine(typeof line === "string" ? line : JSON.stringify(line))?.events ?? []);
const runOf = (over: Partial<DriverRun> = {}): DriverRun => ({ prompt: "--help", mode: "bypassPermissions", attachments: [], uploadsDir: "/uploads", launchArgs: [], ownEnv: false, ...over });

afterAll(removeTempDirs);

describe("driver commands", () => {
  test("no agent gets the prompt as an argument", () => {
    for (const driver of Object.values(AGENT_DRIVERS)) {
      const { argv, stdin } = driver.command(runOf());
      expect(argv).not.toContain("--help");
      expect(stdin).toContain("--help");
    }
  });

  test("plan mode never skips permissions, and resumes name the session", () => {
    for (const driver of Object.values(AGENT_DRIVERS)) {
      const { argv } = driver.command(runOf({ mode: "plan", resumeSessionId: "ses-1" }));
      expect(argv.join(" ")).not.toMatch(/bypass|--force|--auto|dangerously/);
      expect(argv.join(" ")).toContain("ses-1");
    }
  });
});

describe("antigravity", () => {
  test("reads a real run", () => {
    const parser = new AntigravityStreamParser();
    const events = read(parser, readFileSync(join(import.meta.dir, "../fixtures/antigravity-run.ndjson"), "utf8").split("\n"));
    expect(events.map((event) => event.kind)).toEqual(["system", "tool_use", "tool_result", "tool_use", "tool_result", "text"]);
    const done = parser.finish()!;
    expect(done.result).toMatchObject({ isError: false, usage: { inputTokens: 17968, outputTokens: 627, cacheReadTokens: 22690 } });
    expect(done.result.result).toStartWith("I have created the implementation plan");
  });

  test("lists models by their tab-separated lines", () => {
    expect(parseAntigravityModels("Fetching models\ngemini-low\tGemini (Low)\n")).toEqual([{ id: "gemini-low", label: "Gemini (Low)", efforts: [] }]);
  });
});

describe("codex", () => {
  test("shows commands once and unwraps the shell", () => {
    const item = { id: "1", type: "command_execution", command: "/bin/bash -lc 'ls -a'" };
    const events = read(new CodexStreamParser(), [{ type: "item.started", item }, { type: "item.completed", item: { ...item, aggregated_output: "x", exit_code: 1 } }]);
    expect(events).toEqual([{ kind: "tool_use", tool: "Bash", summary: "ls -a" }, { kind: "tool_result", tool: "Bash", isError: true, summary: "x" }]);
  });

  test("a failed turn ends in its API message", () => {
    const parser = new CodexStreamParser();
    const message = JSON.stringify({ error: { message: "No such model" } });
    expect(read(parser, [{ type: "error", message }, { type: "turn.failed", error: { message } }])).toHaveLength(1);
    expect(parser.finish()?.result).toMatchObject({ isError: true, result: "No such model" });
  });

  test("keeps only how it is signed in", () => {
    expect(parseCodexAuth("Logged in using an API key - sk-abc***")).toEqual({ state: "signed_in", label: "API key" });
    expect(parseCodexAuth("Not logged in").state).toBe("signed_out");
  });
});

describe("cursor", () => {
  test("maps tools, thinking and the result", () => {
    const parser = new CursorStreamParser();
    const events = read(parser, [
      { type: "system", subtype: "init", session_id: "c1", model: "Auto" },
      { type: "thinking", subtype: "delta", text: "hm" },
      { type: "tool_call", subtype: "started", call_id: "t", tool_call: { shellToolCall: { args: { command: "ls" } } } },
      { type: "tool_call", subtype: "completed", call_id: "t", tool_call: { shellToolCall: { args: { command: "ls" }, result: { success: { stdout: "a" } } } } },
      { type: "assistant", message: { content: [{ type: "text", text: "Done" }] } },
      { type: "result", subtype: "success", is_error: false, result: "Done" },
    ]);
    expect(events.map((event) => event.kind)).toEqual(["system", "thinking", "tool_use", "tool_result", "text"]);
    expect(parser.finish()?.result).toMatchObject({ isError: false, result: "Done" });
  });

  test("reads models and sign-in without the account", () => {
    expect(parseCursorModels("Available models\nauto - Auto (default)\n")).toEqual([{ id: "auto", label: "Auto", efforts: [] }]);
    expect(parseCursorAuth('{"isAuthenticated":true,"email":"a@b.c"}')).toEqual({ state: "signed_in", label: null });
  });
});

test("claude lists older models by full name, each with the effort levels it has", () => {
  const find = (id: string) => CLAUDE_MODELS.find((model) => model.id === id);
  expect(new Set(CLAUDE_MODELS.map(({ id }) => id)).size).toBe(CLAUDE_MODELS.length);
  expect(CLAUDE_MODELS.every(({ id, efforts }) => modelFitsAgent({ agent: "claude", model: id }) && efforts.every((effort) => effortFitsAgent({ agent: "claude", effort })))).toBe(true);
  expect(find("claude-opus-4-6")?.efforts).toEqual(["low", "medium", "high", "max"]);
  expect(find("claude-haiku-4-5")?.efforts).toEqual([]);
  expect(find("claude-sonnet-4-5")).toBeUndefined();
  expect(AGENT_DRIVERS.claude.command(runOf({ model: "claude-opus-4-6", effort: "max" })).argv.join(" ")).toContain("--model claude-opus-4-6 --effort max");
});

test("claude's sign-in shows the plan, never the account", () => {
  expect(parseClaudeAuth('{"loggedIn":true,"subscriptionType":"max","email":"a@b.c"}')).toEqual({ state: "signed_in", label: "Claude Max" });
});

test("CLIs are found on PATH, then where their installers put them", () => {
  const home = makeTempDir("home");
  const [local] = installDirs(home, {});
  const dir = makeTempDir("path");
  installFixture(dir, "fake-codex.sh", "tess-fake-cli");
  expect(resolveBinary("tess-fake-cli", home, { PATH: dir })).toBe(join(dir, "tess-fake-cli"));
  expect(resolveBinary("tess-fake-cli", home, { PATH: "/nonexistent" })).toBeNull();
  expect(local).toBe(join(home, ".local/bin"));
  expect(pathWith("/a/bin/x", "/usr/bin")).toBe("/usr/bin:/a/bin");
});
