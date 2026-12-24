import { describe, expect, test } from "bun:test";
import { canForkRun, StartAgentRunSchema } from "../src";

const run = { id: "run_a", agent: "claude", state: "succeeded", sessionId: "s1", startedAt: "2026-01-01T00:00:00.000Z", forkedFromSessionId: null } as const;
const later = { ...run, id: "run_b", startedAt: "2026-01-02T00:00:00.000Z" } as const;

describe("canForkRun", () => {
  test("Claude chats fork from any finished turn", () => {
    expect(canForkRun(run, [run, later])).toBe(true);
    expect(canForkRun({ ...run, state: "running" }, [])).toBe(false);
    expect(canForkRun({ ...run, sessionId: null }, [])).toBe(false);
  });

  test("OpenCode chats fork from their newest turn only", () => {
    const [first, last] = [{ ...run, agent: "opencode" } as const, { ...later, agent: "opencode" } as const];
    expect(canForkRun(first, [first, last])).toBe(false);
    expect(canForkRun(last, [first, last])).toBe(true);
  });

  test("not with other agents or a controller that cannot fork", () => {
    expect(canForkRun({ ...run, agent: "codex" }, [])).toBe(false);
    expect(canForkRun({ ...run, forkedFromSessionId: undefined }, [])).toBe(false);
  });
});

describe("StartAgentRun fork", () => {
  test("takes a run or a session, never together with resumeSessionId", () => {
    expect(StartAgentRunSchema.safeParse({ prompt: "hi", fork: { sessionId: "s1" } }).success).toBe(true);
    expect(StartAgentRunSchema.safeParse({ prompt: "hi", fork: {} }).success).toBe(false);
    expect(StartAgentRunSchema.safeParse({ prompt: "hi", fork: { sessionId: "s1" }, resumeSessionId: "s1" }).success).toBe(false);
  });
});
