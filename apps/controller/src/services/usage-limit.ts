const LIMIT = /limit|quota|allowance|too many requests|\b429\b|exhausted/i;

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const UNIT_MS: Record<string, number> = { ms: 1, s: SECOND, m: MINUTE, h: HOUR, d: DAY, w: 7 * DAY };
const UNIT = "ms|milliseconds?|weeks?|w|days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s";
const DURATION = new RegExp(`(?:resets?|retry|again|available)\\s+(?:in|after)\\s+((?:\\d+(?:\\.\\d+)?\\s*(?:${UNIT})(?![a-z])[\\s,]*(?:and\\s+)?)+)`, "i");
/** Go writes durations without spaces: `1h0m32s`. */
const COMPACT_DURATION = /(?:resets?|retry|again|available)\s+(?:in|after)\s+((?:\d+(?:\.\d+)?(?:ms|[wdhms]))+)/i;
const DURATION_PART = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${UNIT})`, "gi");

const ISO = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})/;
const EPOCH = /\|(\d{10})\b/;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const CLOCK = new RegExp(
  `(?:resets?|again)\\s+(?:at\\s+|on\\s+)?(?:(${MONTHS.join("|")})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?(?:,|\\s+at)?\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)(?:\\s*\\(([^)]+)\\))?`,
  "i",
);
/** A clock time this recently gone is the reset that just happened, not the same time tomorrow. */
const JUST_RESET_MS = 10 * MINUTE;

function duration(text: string): number | null {
  const found = COMPACT_DURATION.exec(text)?.[1];
  const spelled = DURATION.exec(text)?.[1];
  const parts = (spelled && spelled.length >= (found?.length ?? 0) ? spelled : found) ?? null;
  if (!parts) return null;
  return [...parts.matchAll(DURATION_PART)].reduce((total, [, amount, unit]) => {
    const name = unit!.toLowerCase();
    return total + Number(amount) * (UNIT_MS[name.startsWith("ms") || name.startsWith("milli") ? "ms" : name[0]!] ?? 0);
  }, 0);
}

type WallClock = { year: number; month: number; day: number; hour: number; minute: number };

function wallClock(at: number, timeZone: string | undefined): WallClock & { second: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
  }).formatToParts(at);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { year: value("year"), month: value("month") - 1, day: value("day"), hour: value("hour"), minute: value("minute"), second: value("second") };
}

function zonedTime({ year, month, day, hour, minute }: WallClock, timeZone: string | undefined): number {
  const target = Date.UTC(year, month, day, hour, minute);
  const offset = (at: number) => {
    const wall = wallClock(at, timeZone);
    return Date.UTC(wall.year, wall.month, wall.day, wall.hour, wall.minute, wall.second) - Math.floor(at / SECOND) * SECOND;
  };
  return target - offset(target - offset(target));
}

function knownZone(name: string | undefined): string | undefined {
  if (!name) return undefined;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: name.trim() }).resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

function clockTime(text: string, now: number): number | null {
  const match = CLOCK.exec(text);
  if (!match) return null;
  const [, monthName, dayText, yearText, hourText, minuteText, half, zoneName] = match;
  const hour = (Number(hourText) % 12) + (half!.toLowerCase() === "pm" ? 12 : 0);
  const minute = Number(minuteText ?? 0);
  if (Number(hourText) > 12 || minute > 59) return null;
  const zone = knownZone(zoneName);
  const today = wallClock(now, zone);
  const earliest = now - JUST_RESET_MS;
  if (!monthName) {
    const at = zonedTime({ ...today, hour, minute }, zone);
    return at >= earliest ? at : zonedTime({ ...today, day: today.day + 1, hour, minute }, zone);
  }
  const date = { month: MONTHS.indexOf(monthName.toLowerCase()), day: Number(dayText), hour, minute };
  const at = zonedTime({ ...date, year: yearText ? Number(yearText) : today.year }, zone);
  return at >= earliest || yearText ? at : zonedTime({ ...date, year: today.year + 1 }, zone);
}

/**
 * When the usage limit an agent's error talks about resets, in milliseconds; null when it is another error or names no time.
 * `reported` is the time the agent gave apart from its message, which is exact.
 */
export function limitReset(error: string | null, now: number, reported: number | null = null): number | null {
  if (!error || !LIMIT.test(error)) return null;
  if (reported !== null) return reported;
  const wait = duration(error);
  if (wait !== null) return now + wait;
  const iso = ISO.exec(error)?.[0];
  if (iso) return Date.parse(iso);
  const epoch = EPOCH.exec(error)?.[1];
  return epoch ? Number(epoch) * SECOND : clockTime(error, now);
}

/** Resets are given to the minute, and clocks differ. */
const RESET_MARGIN_MS = 30 * SECOND;
/** A turn that was itself started after a reset and got nowhere waits at least this long, whatever the provider says. */
const REPEAT_WAIT_MS = 5 * MINUTE;

export function resumeTime(resetsAt: number, now: number, repeated = false): number {
  return Math.max(resetsAt + RESET_MARGIN_MS, repeated ? now + REPEAT_WAIT_MS : now);
}
