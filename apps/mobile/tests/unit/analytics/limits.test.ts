import { accountLimitsView, limitTone, resetLabel } from "@/features/analytics/utils/limits";

const NOW = Date.parse("2026-12-14T12:00:00.000Z");

describe("plan limits", () => {
  it("labels resets", () => {
    expect(resetLabel(null, NOW)).toBe("Starts with your next message");
    expect(resetLabel("2026-12-14T14:10:00.000Z", NOW)).toBe("Resets in 2h 10m");
    expect(resetLabel("2026-12-17T16:00:00.000Z", NOW)).toBe("Resets in 3d 4h");
    expect(resetLabel("2026-12-14T11:00:00.000Z", NOW)).toBe("Resets now");
  });

  it("picks a tone", () => {
    expect(limitTone(0.2)).toBe("ok");
    expect(limitTone(0.75)).toBe("warning");
    expect(limitTone(0.95)).toBe("danger");
  });

  it("builds rows and clamps over-use", () => {
    const view = accountLimitsView(
      {
        accountId: "claude",
        session: { utilization: 42.4, resetsAt: "2026-12-14T14:00:00.000Z" },
        weekly: { utilization: 120, resetsAt: null },
        weeklyOpus: null,
        weeklySonnet: null,
        error: null,
      },
      "me",
      NOW,
    );
    expect(view.rows.map((row) => [row.id, row.percent, row.ratio])).toEqual([
      ["session", "42%", 0.424],
      ["weekly", "120%", 1],
    ]);
  });

  it("keeps the error only when there are no rows", () => {
    const view = accountLimitsView(
      { accountId: "a", session: null, weekly: null, weeklyOpus: null, weeklySonnet: null, error: "nope" },
      "a",
      NOW,
    );
    expect(view.error).toBe("nope");
  });
});
