import { describe, expect, it } from "bun:test";

import { recentChatRuns } from "../src";

const NOW = Date.parse("2026-06-30T00:00:00.000Z");
const run = (id: string, startedAt: string, patch: { sessionId?: string; resumedSessionId?: string; state?: string } = {}) => ({
  id,
  startedAt,
  sessionId: null as string | null,
  resumedSessionId: null as string | null,
  state: "succeeded",
  ...patch,
});
const ids = (runs: { id: string }[]) => runs.map((item) => item.id);

describe("recentChatRuns", () => {
  it("dates a chat by its first run, not by its replies", () => {
    const runs = [
      run("reply", "2026-06-29T00:00:00.000Z", { sessionId: "b", resumedSessionId: "a" }),
      run("first", "2026-01-01T00:00:00.000Z", { sessionId: "a" }),
      run("new", "2026-06-20T00:00:00.000Z"),
    ];
    expect(ids(recentChatRuns(runs, NOW))).toEqual(["new"]);
  });

  it("keeps older chats that are running or still wanted, with all their turns", () => {
    const runs = [
      run("first", "2026-01-01T00:00:00.000Z", { sessionId: "a" }),
      run("live", "2026-02-01T00:00:00.000Z", { sessionId: "a", state: "running" }),
      run("waiting", "2026-03-01T00:00:00.000Z"),
      run("old", "2026-03-01T00:00:01.000Z"),
    ];
    expect(ids(recentChatRuns(runs, NOW, (item) => item.id === "waiting"))).toEqual(["first", "live", "waiting"]);
  });
});
