import { describe, expect, test } from "bun:test";
import { canForkRun, chatForks, StartAgentRunSchema } from "../src";

const run = { id: "run_a", agent: "claude", state: "succeeded", sessionId: "s1", startedAt: "2026-01-01T00:00:00.000Z", forkedFromSessionId: null } as const;
const later = { ...run, id: "run_b", startedAt: "2026-01-02T00:00:00.000Z" } as const;

describe("canForkRun", () => {
  test("Claude chats fork from any finished turn", () => {
    expect(canForkRun(run, [run, later])).toBe(true);
    expect(canForkRun({ ...run, state: "running" }, [])).toBe(false);
    expect(canForkRun({ ...run, sessionId: null }, [])).toBe(false);
  });

  test("chat-only agents fork from their newest turn only", () => {
    for (const agent of ["opencode", "codex", "cursor", "antigravity"] as const) {
      const [first, last] = [{ ...run, agent } as const, { ...later, agent } as const];
      expect(canForkRun(first, [first, last])).toBe(false);
      expect(canForkRun(last, [first, last])).toBe(true);
    }
  });

  test("not when the controller cannot fork or the chat has no session", () => {
    expect(canForkRun({ ...run, forkedFromSessionId: undefined }, [])).toBe(false);
    expect(canForkRun({ ...run, sessionId: null }, [])).toBe(false);
  });
});

describe("chatForks", () => {
  test("covers a fork's replies, also in a new session, but not the original", () => {
    const fork = { ...later, id: "run_f", sessionId: "f1", forkedFromSessionId: "s1" };
    const reply = { ...later, id: "run_g", sessionId: "f2", resumedSessionId: "f1", startedAt: "2026-01-03T00:00:00.000Z" };
    const started = { ...later, id: "run_h", sessionId: null, forkedFromSessionId: "f2", startedAt: "2026-01-04T00:00:00.000Z" };
    const { byRun, bySession } = chatForks([started, reply, fork, run]);
    expect(Object.fromEntries(byRun)).toEqual({ run_f: "s1", run_g: "s1", run_h: "f2" });
    expect(Object.fromEntries(bySession)).toEqual({ f1: "s1", f2: "s1" });
  });
});

describe("StartAgentRun fork", () => {
  test("takes a run or a session, never together with resumeSessionId", () => {
    expect(StartAgentRunSchema.safeParse({ prompt: "hi", fork: { sessionId: "s1" } }).success).toBe(true);
    expect(StartAgentRunSchema.safeParse({ prompt: "hi", fork: {} }).success).toBe(false);
    expect(StartAgentRunSchema.safeParse({ prompt: "hi", fork: { sessionId: "s1" }, resumeSessionId: "s1" }).success).toBe(false);
  });
});
