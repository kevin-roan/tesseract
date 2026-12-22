import { sampleClaudeAccountList } from "@tesseract/protocol/fixtures";
import { describe, expect, it } from "vitest";
import { limitTone, planLimits, resetLabel } from "./plan-limits";

const NOW = Date.parse("2026-12-14T12:00:00Z") / 1000;
const EMPTY = { session: null, weekly: null, weeklyOpus: null, weeklySonnet: null, error: null };

describe("plan limits", () => {
  it("labels resets", () => {
    expect(resetLabel(null, NOW)).toBe("Starts with your next message");
    expect(resetLabel("2026-12-14T14:10:00Z", NOW)).toBe("Resets in 2h 10m");
    expect(resetLabel("2026-12-17T16:00:00Z", NOW)).toBe("Resets in 3d 4h");
    expect(resetLabel("2026-12-14T11:00:00Z", NOW)).toBe("Resets now");
  });

  it("picks a tone", () => {
    expect([0.2, 0.7, 0.9].map(limitTone)).toEqual(["success", "warning", "danger"]);
  });

  it("names accounts, clamps over-use and leaves out accounts without limits", () => {
    const limits = {
      fetchedAt: "2026-12-14T12:00:00Z",
      accounts: [
        { ...EMPTY, accountId: "claude", session: { utilization: 42.4, resetsAt: null }, weekly: { utilization: 120, resetsAt: null } },
        { ...EMPTY, accountId: "claude-work", error: "Sign-in expired" },
        { ...EMPTY, accountId: "claude-other", weeklyOpus: { utilization: 0, resetsAt: null } },
      ],
    };
    const accounts = planLimits(limits, sampleClaudeAccountList, NOW);
    expect(accounts.map((account) => account.name)).toEqual(["dev@example.com", "claude-other"]);
    expect(accounts[0]?.items.map((item) => [item.label, item.percent, item.progress])).toEqual([
      ["5-hour session", "42%", 0.424],
      ["Weekly", "120%", 1],
    ]);
  });
});
