import { describe, expect, test } from "bun:test";
import { limitReset, resumeTime } from "../../src/services/usage-limit";

const NOW = Date.parse("2026-12-25T17:49:49.000Z");
const reset = (error: string | null, now = NOW, reported: number | null = null) => {
  const at = limitReset(error, now, reported);
  return at === null ? null : new Date(at).toISOString();
};

describe("limitReset", () => {
  test("reads Claude's clock times in the zone it names", () => {
    expect(reset("You've hit your 5-hour limit · resets 2:20am (Asia/Kolkata)")).toBe("2026-12-25T20:50:00.000Z");
    expect(reset("You've hit your 5-hour limit · resets 8:50pm (Asia/Kolkata)")).toBe("2026-12-26T15:20:00.000Z");
    expect(reset("You've hit your weekly limit · resets Dec 28, 9am (Asia/Kolkata)")).toBe("2026-12-28T03:30:00.000Z");
    expect(reset("You've hit your weekly limit · resets Jan 2 at 9am (America/New_York)")).toBe("2027-01-02T14:00:00.000Z");
    expect(reset("Claude AI usage limit reached|1798300000")).toBe(new Date(1_798_300_000_000).toISOString());
  });

  test("a time that has just gone is this reset, not tomorrow's", () => {
    expect(reset("5-hour limit reached · resets 11:15pm (Asia/Kolkata)")).toBe("2026-12-25T17:45:00.000Z");
  });

  test("reads durations", () => {
    const after = (seconds: number) => new Date(NOW + seconds * 1_000).toISOString();
    const quota = "Individual quota reached. Please upgrade your subscription to increase your limits.";
    expect(reset(`${quota} Resets in 2m35s.`)).toBe(after(155));
    expect(reset(`${quota} Resets in 58m44s.`)).toBe(after(3_524));
    expect(reset(`${quota} Resets in 1h0m32s.`)).toBe(after(3_632));
    expect(reset("You've hit your usage limit. Try again in 3 days 4 hours 5 minutes.")).toBe(after(273_900));
    expect(reset("Quota exceeded. Please retry in 45.5s")).toBe(after(45.5));
    expect(reset("Rate limit reached, retry after 1 hour and 30 minutes")).toBe(after(5_400));
    expect(reset("Rate limit reached, retry in 500ms")).toBe(after(0.5));
  });

  test("prefers the time the agent reported, and only for limits", () => {
    expect(reset("You've hit your 5-hour limit · resets 2:20am (Asia/Kolkata)", NOW, NOW + 1_000)).toBe(new Date(NOW + 1_000).toISOString());
    expect(reset("wine crashed", NOW, NOW + 1_000)).toBeNull();
    expect(reset("Connection lost, try again in 5 minutes")).toBeNull();
    expect(reset("You've hit your usage limit")).toBeNull();
    expect(reset(null)).toBeNull();
  });

  test("leaves a margin after the reset, and a longer one when the last try got nowhere", () => {
    expect(resumeTime(NOW + 60_000, NOW)).toBe(NOW + 90_000);
    expect(resumeTime(NOW - 60_000, NOW)).toBe(NOW);
    expect(resumeTime(NOW, NOW, true)).toBe(NOW + 300_000);
  });
});
