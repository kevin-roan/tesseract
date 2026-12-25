import type { AgentRun } from "@tesseract/protocol";
import { describe, expect, it } from "vitest";
import { buildTimeline } from "./model";
import { followUpIds, isFollowUp } from "../../../features/agents/model";
import { activityLine, activitySummary, earlierRuns, forkableTurn, formatBytes, formatTimer, plainText, previousRun, projectName, runBrief, runTitle, stateLabel, stateTone } from "./run-info";

const START = "2026-10-07T10:00:00.000Z";
const NOW = Date.parse("2026-10-07T17:00:00.000Z") / 1000;

const run = (overrides: Partial<AgentRun> = {}): AgentRun => ({
  id: "run_a",
  projectId: "tesseract",
  prompt: "Do it",
  title: null,
  agent: "claude",
  providerId: null,
  mode: null,
  model: null,
  effort: null,
  attachments: [],
  sessionId: "e06b331b-7f2e-4d8a",
  claudeAccountId: "claude-work",
  state: "cancelled",
  startedAt: START,
  endedAt: "2026-10-07T10:00:22.000Z",
  usage: null,
  result: null,
  error: null,
  archivedAt: null,
  ...overrides,
});

describe("run titles", () => {
  it("cleans the first non-empty line", () => {
    expect(runTitle("\n\n## **Fix** the `build`\nmore")).toBe("Fix the build");
    expect(runTitle("- [docs](http://x) item")).toBe("docs item");
    expect(runTitle("1) step   one")).toBe("step one");
    expect(runTitle("   ")).toBe("Untitled conversation");
    expect(runTitle("a".repeat(90))).toBe(`${"a".repeat(79)}…`);
    expect(plainText("~~old~~ _new_ __bold__")).toBe("old new bold");
  });
});

describe("meta lines", () => {
  it("briefs a finished run with its duration and tokens", () => {
    const usage = { inputTokens: 12_000, outputTokens: 3_400, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 327_230 };
    expect(runBrief(run({ state: "succeeded", endedAt: "2026-10-07T10:01:36.000Z", usage }), NOW)).toBe("Done in 1m 36s · 327k tokens · 12k in · 3.4k out");
    expect(runBrief(run(), NOW)).toBe("Cancelled in 22s");
  });

  it("summarises an activity live and once done", () => {
    const live = buildTimeline(run({ state: "running", endedAt: null }), [
      { kind: "tool_use", seq: 1, ts: START, tool: "Bash", summary: "bun run test" },
    ]).at(-1)!;
    expect(activitySummary(live, Date.parse(START) / 1000 + 4)).toEqual({ active: true, title: "Working", value: "00:04", line: "Bash · bun run test" });
    const done = buildTimeline(run({ state: "succeeded", endedAt: "2026-10-07T10:06:00.000Z" }), [
      { kind: "tool_use", seq: 1, ts: START, tool: "Bash", summary: "ls" },
    ])[1]!;
    expect(activitySummary(done, NOW)).toMatchObject({ active: false, title: "Worked for", value: "6m", line: null });
    const instant = { ...done, endedAt: START };
    expect(activitySummary(instant, NOW)).toMatchObject({ title: "1 step", value: null });
    expect(activityLine([])).toBeNull();
    expect(formatTimer(3723)).toBe("1:02:03");
  });

  it("maps states and project names", () => {
    expect(stateLabel("succeeded")).toBe("Done");
    expect(stateLabel("weird")).toBe("Weird");
    expect(stateTone("running")).toBe("info");
    expect(stateTone("weird")).toBe("neutral");
    expect(projectName("x", {})).toBe("x");
  });
});

describe("previousRun", () => {
  it("finds the latest earlier run of the same session", () => {
    const current = run({ id: "run_c", startedAt: "2026-10-07T12:00:00.000Z" });
    const older = run({ id: "run_o", startedAt: "2026-10-07T09:00:00.000Z" });
    const newest = run({ id: "run_n", startedAt: "2026-10-07T11:00:00.000Z" });
    const later = run({ id: "run_l", startedAt: "2026-10-07T13:00:00.000Z" });
    const other = run({ id: "run_x", sessionId: "other", startedAt: "2026-10-07T11:30:00.000Z" });
    expect(previousRun(current, [older, newest, later, other, current])?.id).toBe("run_n");
    expect(previousRun(run({ sessionId: null }), [older])).toBeNull();
    expect(earlierRuns(current, [older, newest, later, other, current]).map((turn) => turn.id)).toEqual(["run_o", "run_n"]);
  });

  it("chains follow-ups across changed session ids via resumedSessionId", () => {
    const first = run({ id: "run_1", sessionId: "s1", resumedSessionId: null, startedAt: "2026-10-07T09:00:00.000Z" });
    const second = run({ id: "run_2", sessionId: "s2", resumedSessionId: "s1", startedAt: "2026-10-07T10:00:00.000Z" });
    const third = run({ id: "run_3", sessionId: "s3", resumedSessionId: "s2", startedAt: "2026-10-07T11:00:00.000Z" });
    expect(earlierRuns(third, [third, first, second]).map((turn) => turn.id)).toEqual(["run_1", "run_2"]);
  });
});

describe("formatBytes", () => {
  it("uses binary units with one trimmed decimal", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(20 * 1024 * 1024)).toBe("20 MB");
    expect(formatBytes(150 * 1024)).toBe("150 KB");
  });
});

describe("forked chats", () => {
  const later = (id: string, minute: number, overrides: Partial<AgentRun>) => run({ id, startedAt: `2026-10-07T10:0${minute}:00.000Z`, forkedFromSessionId: null, ...overrides });
  const first = later("run_1", 1, { sessionId: "original" });
  const second = later("run_2", 2, { sessionId: "original" });
  const fork = later("run_3", 3, { sessionId: "fork", forkedFromSessionId: "original", forkedFromRunId: "run_1" });
  const reply = later("run_4", 4, { sessionId: "fork" });
  const runs = [first, second, fork, reply];

  it("show the copied turns but stay a chat of their own", () => {
    expect(earlierRuns(reply, runs).map(({ id }) => id)).toEqual(["run_1", "run_3"]);
    expect(isFollowUp(fork, runs)).toBe(false);
    expect([...followUpIds(runs)]).toEqual(["run_2", "run_4"]);
    expect(earlierRuns(reply, [fork, reply])).toEqual([fork]);
    const whole = later("run_5", 5, { sessionId: "whole", resumedSessionId: null, forkedFromSessionId: "original", forkedFromRunId: null });
    expect(earlierRuns(whole, [...runs, whole]).map(({ id }) => id)).toEqual(["run_1", "run_2"]);
  });

  it("fork from their own newest finished turn", () => {
    expect(forkableTurn({ ...reply, state: "running" }, runs)).toBe(fork);
    expect(forkableTurn({ ...fork, state: "running", sessionId: null }, runs)).toBeNull();
  });
});
