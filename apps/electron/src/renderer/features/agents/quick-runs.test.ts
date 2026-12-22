import { sampleAgentRun } from "@tesseract/protocol/fixtures";
import { describe, expect, it } from "vitest";
import { addQuickRun, quickRuns } from "./quick-runs";

const run = (id: string, sessionId: string | null, startedAt: string) => ({ ...sampleAgentRun, id, sessionId, startedAt });

describe("quick runs", () => {
  it("adds newest first, once, up to the limit", () => {
    expect(addQuickRun(["b", "a"], "c", 2)).toEqual(["c", "b"]);
    expect(addQuickRun(["b", "a"], "a", 5)).toEqual(["a", "b"]);
  });

  it("keeps the sent order, skips missing runs and follows a continued conversation", () => {
    const runs = [run("a", "s1", "2026-01-01T00:00:00Z"), run("a2", "s1", "2026-01-02T00:00:00Z"), run("b", null, "2026-01-01T00:00:00Z"), run("c", null, "2026-01-03T00:00:00Z")];
    expect(quickRuns(["b", "gone", "a"], runs).map(({ id, latest }) => [id, latest.id])).toEqual([
      ["b", "b"],
      ["a", "a2"],
    ]);
  });
});
