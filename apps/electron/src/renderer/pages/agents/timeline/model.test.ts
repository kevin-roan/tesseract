import type { AgentRun, AgentRunEvent } from "@tesseract/protocol";
import { describe, expect, it } from "vitest";
import { addEvents, buildTimeline, EMPTY_EVENT_LOG, orderedEvents } from "./model";

const TS = "2026-10-07T10:00:00.000Z";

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
  sessionId: "s1",
  claudeAccountId: null,
  state: "succeeded",
  startedAt: TS,
  endedAt: TS,
  usage: null,
  result: null,
  error: null,
  archivedAt: null,
  ...overrides,
});

const text = (seq: number, value: string): AgentRunEvent => ({ kind: "text", seq, ts: TS, text: value });
const use = (seq: number, tool: string, summary = "cmd"): AgentRunEvent => ({ kind: "tool_use", seq, ts: TS, tool, summary });
const result = (seq: number, tool: string | null, isError = false, summary = "out"): AgentRunEvent => ({
  kind: "tool_result",
  seq,
  ts: TS,
  tool,
  isError,
  summary,
});
const system = (seq: number, value: string): AgentRunEvent => ({ kind: "system", seq, ts: TS, text: value });

describe("event log", () => {
  it("deduplicates by seq and keeps the same instance when nothing changes", () => {
    const log = addEvents(EMPTY_EVENT_LOG, [text(2, "b"), text(1, "a")]);
    expect(orderedEvents(log).map((event) => event.seq)).toEqual([1, 2]);
    expect(addEvents(log, [text(1, "a")])).toBe(log);
    const replaced = addEvents(log, [text(1, "a2")]);
    expect(replaced).not.toBe(log);
    expect(orderedEvents(replaced)[0]).toMatchObject({ text: "a2" });
  });
});

const LATER = "2026-10-07T10:00:05.000Z";

describe("buildTimeline", () => {
  it("starts with the prompt and ends with the outcome for final runs", () => {
    const items = buildTimeline(run(), [text(1, "hello")]);
    expect(items.map((entry) => entry.key)).toEqual(["prompt", "text-1", "outcome-succeeded"]);
  });

  it("folds the work between replies into activities and drops the run summary", () => {
    const items = buildTimeline(run({ endedAt: LATER }), [
      system(1, "Session started (model claude-opus, cwd /w)"),
      use(2, "Bash"),
      result(3, "Bash"),
      { ...text(4, "done"), ts: LATER },
      system(5, "Run finished in 5 s, 2 turns, 10 tokens"),
    ]);
    expect(items.map((entry) => entry.key)).toEqual(["prompt", "activity-0", "text-4", "outcome-succeeded"]);
    expect(items[1]).toMatchObject({ startedAt: TS, endedAt: LATER });
    expect(items[1]?.steps.map((step) => [step.key, step.status])).toEqual([
      ["system-1", "unknown"],
      ["tool-2", "ok"],
    ]);
  });

  it("merges consecutive text and skips empty text and system events", () => {
    const items = buildTimeline(run({ state: "running" }), [text(1, "a"), text(2, "b"), system(3, "  "), text(4, " "), system(5, "x")]);
    expect(items.map((entry) => entry.key)).toEqual(["prompt", "text-1", "activity-2"]);
    expect(items[1]?.text).toBe("a\n\nb");
    expect(items[2]?.steps.map((step) => step.key)).toEqual(["system-5"]);
  });

  it("closes the oldest open tool with the same name", () => {
    const steps = buildTimeline(run({ state: "running" }), [use(1, "Bash"), use(2, "Read"), use(3, "Bash"), result(4, "Bash", true, "boom")])[1]!.steps;
    expect(steps.map((entry) => [entry.key, entry.status, entry.result])).toEqual([
      ["tool-1", "error", "boom"],
      ["tool-2", "pending", null],
      ["tool-3", "pending", null],
    ]);
  });

  it("closes any open tool for a nameless result and adds standalone results", () => {
    const steps = buildTimeline(run({ state: "running" }), [use(1, "Read"), result(2, null), result(3, "Grep", false, "3 hits")])[1]!.steps;
    expect(steps[0]).toMatchObject({ key: "tool-1", status: "ok" });
    expect(steps[1]).toMatchObject({ key: "result-3", tool: "Grep", status: "ok", result: "3 hits", text: "" });
  });

  it("marks open tools unknown once the run is final", () => {
    const items = buildTimeline(run({ state: "cancelled" }), [use(1, "Bash")]);
    expect(items[1]?.steps[0]).toMatchObject({ status: "unknown", result: null });
    expect(items[2]).toMatchObject({ key: "outcome-cancelled", state: "cancelled" });
  });

  it("adds the result to the outcome only when it is new", () => {
    expect(buildTimeline(run({ result: "Done." }), [text(1, "All good. Done.")]).at(-1)?.text).toBe("");
    expect(buildTimeline(run({ result: "Summary" }), [text(1, "All good")]).at(-1)?.text).toBe("Summary");
    expect(buildTimeline(run({ state: "failed", result: "boom", error: "boom" }), []).at(-1)).toMatchObject({ text: "", error: "boom" });
  });

  it("keeps the reply to copy on the outcome", () => {
    expect(buildTimeline(run({ result: "Done." }), [text(1, "All good. Done.")]).at(-1)?.result).toBe("Done.");
    expect(buildTimeline(run({ result: null }), [text(1, "All good")]).at(-1)?.result).toBe("All good");
    expect(buildTimeline(run({ state: "cancelled", result: null }), []).at(-1)?.result).toBeNull();
  });

  it("ends a running run on a live activity that keeps its key", () => {
    const waiting = buildTimeline(run({ state: "running" }), [text(1, "On it")]);
    expect(waiting.map((entry) => entry.kind)).toEqual(["prompt", "text", "activity"]);
    expect(waiting.at(-1)).toMatchObject({ key: "activity-1", endedAt: null, steps: [] });
    expect(buildTimeline(run({ state: "running" }), [text(1, "On it"), use(2, "Bash")]).at(-1)?.key).toBe("activity-1");
    expect(buildTimeline(null, [text(1, "x")]).map((entry) => entry.key)).toEqual(["text-1"]);
  });
});
