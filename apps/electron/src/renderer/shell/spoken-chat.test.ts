import { sampleAgentRun } from "@tesseract/protocol/fixtures";
import { describe, expect, it } from "vitest";
import { newestTurn } from "./spoken-chat";

const first = { ...sampleAgentRun, id: "run_1", sessionId: "s1", resumedSessionId: null, startedAt: "2026-12-25T10:00:00.000Z" };
const next = { ...first, id: "run_2", resumedSessionId: "s1", startedAt: "2026-12-25T11:00:00.000Z" };
const other = { ...first, id: "run_3", sessionId: "s2", startedAt: "2026-12-25T12:00:00.000Z" };

describe("newestTurn", () => {
  it("finds where the chat of a reply is now", () => {
    expect(newestTurn([other, next, first], { runId: "run_1" })).toBe("run_2");
    expect(newestTurn([other, next, first], { sessionId: "s1" })).toBe("run_2");
    expect(newestTurn([other], { runId: "run_1" })).toBe("run_1");
    expect(newestTurn([other], { sessionId: "s1" })).toBeUndefined();
  });
});
