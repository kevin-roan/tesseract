import { describe, expect, it } from "vitest";
import { addSeen, isUnseenFinish } from "./seen-runs";

const since = Date.parse("2026-12-16T10:00:00Z");
const finished = { id: "r1", state: "succeeded" as const, endedAt: "2026-12-16T11:00:00Z" };

describe("isUnseenFinish", () => {
  it("flags a run that finished after tracking started and was never opened", () => {
    expect(isUnseenFinish(finished, { since, ids: [] })).toBe(true);
    expect(isUnseenFinish({ ...finished, state: "failed" }, { since, ids: [] })).toBe(true);
  });

  it("clears once the run was opened", () => {
    expect(isUnseenFinish(finished, { since, ids: ["r1"] })).toBe(false);
  });

  it("ignores running, cancelled, older and untracked runs", () => {
    expect(isUnseenFinish({ ...finished, state: "running", endedAt: null }, { since, ids: [] })).toBe(false);
    expect(isUnseenFinish({ ...finished, state: "cancelled" }, { since, ids: [] })).toBe(false);
    expect(isUnseenFinish({ ...finished, endedAt: "2026-12-16T09:00:00Z" }, { since, ids: [] })).toBe(false);
    expect(isUnseenFinish(finished, { since: 0, ids: [] })).toBe(false);
  });
});

describe("addSeen", () => {
  it("keeps the newest ids within the limit and reuses the list when already seen", () => {
    const ids = ["a", "b"];
    expect(addSeen(ids, "a", 3)).toBe(ids);
    expect(addSeen(ids, "c", 2)).toEqual(["b", "c"]);
  });
});
