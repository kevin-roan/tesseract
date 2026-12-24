import { describe, expect, test } from "bun:test";
import { islandProgress, type AgentRunEvent } from "../src/index";

const base = { seq: 1, ts: "2026-09-30T10:00:00.000Z" };
const tool = (name: string, summary = ""): AgentRunEvent => ({ kind: "tool_use", ...base, tool: name, summary });
const text: AgentRunEvent = { kind: "text", ...base, text: "Done" };

describe("islandProgress", () => {
  test("counts tool calls and names the current one", () => {
    expect(islandProgress([])).toEqual({});
    expect(islandProgress([text])).toEqual({});
    expect(islandProgress([tool("Read", "/a/b.ts"), text, tool("Edit", "/a/index.ts")])).toEqual({ steps: 2, step: "Editing index.ts" });
    expect(islandProgress([tool("Read", "/a/b.ts"), text])).toEqual({ steps: 1 });
  });

  test("never shows commands, and copes with cut paths and unknown tools", () => {
    expect(islandProgress([tool("bash", "curl -H 'Authorization: secret'")]).step).toBe("Running a command");
    expect(islandProgress([tool("Write", "/a/very/long…")]).step).toBe("Writing a file");
    expect(islandProgress([tool("mcp__x__y", "secret")]).step).toBe("Using a tool");
  });
});
