import type { AgentRun } from "@tesseract/protocol";
import { sampleAgentRun } from "@tesseract/protocol/fixtures";
import { describe, expect, it } from "vitest";
import { capsuleSummary } from "./capsule-summary";

const NOW = Date.parse("2026-01-01T01:02:03Z") / 1000;
const run = (patch: Partial<AgentRun>): AgentRun => ({ ...sampleAgentRun, state: "running", pendingQuestion: null, startedAt: "2026-01-01T00:58:00Z", ...patch });

describe("capsuleSummary", () => {
  it("shows a timer for one run and a count for more", () => {
    expect(capsuleSummary([run({}), run({ state: "succeeded" })], false, NOW)).toEqual({ value: "04:03", tone: "working" });
    expect(capsuleSummary([run({ startedAt: "2026-01-01T00:00:00Z" })], false, NOW).value).toBe("1:02:03");
    expect(capsuleSummary([run({}), run({ id: "run_2" })], true, NOW)).toEqual({ value: "2 tasks", tone: "working" });
  });

  it("puts a question first", () => {
    const pendingQuestion = { id: "q" } as unknown as AgentRun["pendingQuestion"];
    expect(capsuleSummary([run({}), run({ pendingQuestion })], false, NOW)).toEqual({ value: "Your turn", tone: "waiting" });
  });

  it("falls back to the draft, then to Chat", () => {
    expect(capsuleSummary([run({ state: "failed" })], true, NOW)).toEqual({ value: "Draft", tone: "idle" });
    expect(capsuleSummary([], false, NOW)).toEqual({ value: "Chat", tone: "idle" });
  });
});
