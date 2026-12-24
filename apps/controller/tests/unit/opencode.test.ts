import { describe, expect, test } from "bun:test";
import type { Upload } from "@tesseract/protocol";
import { opencodeArgs } from "../../src/services/opencode";
import { OpencodeStreamParser, parseOpencodeEfforts, parseOpencodeModels } from "../../src/services/opencode-stream";

const session = "ses_d804ca063ffeqcblVViK21XN6h";
const line = (body: Record<string, unknown>) => JSON.stringify({ timestamp: 1, sessionID: session, ...body });
const tokens = (input: number, output: number, read = 0) => ({ total: input + output + read, input, output, reasoning: 0, cache: { write: 0, read } });

const upload = (kind: Upload["kind"], path: string): Upload => ({ id: `upl_${kind}`, name: path, mimeType: "x/y", kind, sizeBytes: 1, path, createdAt: "2026-01-01T00:00:00.000Z" });

describe("opencode stream", () => {
  test("maps steps, tools and text to events and builds the result once it exits", () => {
    const parser = new OpencodeStreamParser();
    const updates = [
      line({ type: "step_start", part: { type: "step-start" } }),
      line({
        type: "tool_use",
        part: { type: "tool", tool: "read", state: { status: "completed", input: { filePath: "/w/a.txt" }, output: "1: hello" } },
      }),
      line({ type: "step_finish", part: { reason: "tool-calls", tokens: tokens(100, 20) } }),
      line({ type: "tool_use", part: { tool: "bash", state: { status: "error", input: { command: "false" }, error: "exit 1" } } }),
      line({ type: "text", part: { type: "text", text: "DONE" } }),
      line({ type: "step_finish", part: { reason: "stop", tokens: tokens(10, 5, 90) } }),
      "not json",
    ].map((text) => parser.parseLine(text));

    expect(updates[0]).toEqual({ sessionId: session, events: [{ kind: "system", text: "Session started (opencode)" }] });
    expect(updates[1]?.events).toEqual([
      { kind: "tool_use", tool: "read", summary: "/w/a.txt" },
      { kind: "tool_result", tool: "read", isError: false, summary: "1: hello" },
    ]);
    expect(updates[3]?.events).toEqual([
      { kind: "tool_use", tool: "bash", summary: "false" },
      { kind: "tool_result", tool: "bash", isError: true, summary: "exit 1" },
    ]);
    expect(updates[4]?.events).toEqual([{ kind: "text", text: "DONE" }]);
    expect(updates[6]).toBeNull();
    expect(parser.finish()).toEqual({
      events: [{ kind: "system", text: "Run finished, 2 steps, 225 tokens" }],
      result: {
        isError: false,
        result: "DONE",
        subtype: "success",
        usage: { inputTokens: 110, outputTokens: 25, cacheReadTokens: 90, cacheWriteTokens: 0, totalTokens: 225 },
      },
    });
  });

  test("an error event fails the run with opencode's message", () => {
    const parser = new OpencodeStreamParser();
    parser.parseLine(line({ type: "error", error: { name: "UnknownError", data: { message: "Model not found" } } }));
    expect(parser.finish()?.result).toMatchObject({ isError: true, result: "Model not found", usage: null });
  });

  test("no result when opencode printed nothing", () => {
    expect(new OpencodeStreamParser().finish()).toBeNull();
  });

  test("effort levels come from the models' variants; anything else reads as none", () => {
    const data = [{ id: "a/b", providerID: "router", variants: [{ id: "minimal" }, { id: "--bad" }, null] }, { id: "plain", providerID: "x", variants: [] }, { id: "old", providerID: "x" }];
    expect(parseOpencodeEfforts(JSON.stringify({ data }))).toEqual({ "router/a/b": ["minimal"] });
    expect(parseOpencodeEfforts("unknown command api")).toEqual({});
    expect(parseOpencodeEfforts("null")).toEqual({});
  });

  test("model list keeps provider/model lines", () => {
    expect(parseOpencodeModels("opencode/big-pickle\n\nINFO something\nanthropic/claude-sonnet-4-5\n")).toEqual(["opencode/big-pickle", "anthropic/claude-sonnet-4-5"]);
  });
});

describe("opencode args", () => {
  test("maps modes, model, attachments and resume; the prompt goes to stdin", () => {
    expect(opencodeArgs("--help", "bypassPermissions")).toEqual({ argv: ["run", "--format", "json", "--auto"], stdin: "--help" });
    expect(opencodeArgs("look", "plan").argv).toEqual(["run", "--format", "json", "--agent", "plan"]);
    const { argv, stdin } = opencodeArgs("go", "acceptEdits", {
      model: "opencode/big-pickle",
      resumeSessionId: session,
      attachments: [upload("image", "/u/shot.png"), upload("file", "/u/data.csv"), upload("audio", "/u/note.m4a")],
    });
    expect(argv).toEqual(["run", "--format", "json", "--model", "opencode/big-pickle", "--file", "/u/shot.png", "--session", session]);
    expect(stdin).toContain("go\n\nAttached files");
    expect(stdin).toContain("/u/data.csv");
    expect(stdin).not.toContain("note.m4a");
    expect(stdin).not.toContain("shot.png");
  });
});
