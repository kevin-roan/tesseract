import type { ClaudeAccountLimits, ClaudeLimit } from "@tesseract/protocol";

export type LimitTone = "ok" | "warning" | "danger";

export type LimitRow = {
  id: string;
  label: string;
  /** 0-1, clamped. */
  ratio: number;
  percent: string;
  reset: string;
  tone: LimitTone;
};

export type AccountLimitsView = {
  accountId: string;
  name: string;
  rows: LimitRow[];
  error: string | null;
};

const WARNING = 0.7;
const DANGER = 0.9;

export const limitTone = (ratio: number): LimitTone => (ratio >= DANGER ? "danger" : ratio >= WARNING ? "warning" : "ok");

/** "Resets in 2h 10m", "Resets in 3d 4h"; empty when the window has not started. */
export function resetLabel(resetsAt: string | null, now: number): string {
  if (!resetsAt) return "Starts with your next message";
  const minutes = Math.max(0, Math.round((Date.parse(resetsAt) - now) / 60_000));
  if (minutes < 1) return "Resets now";
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return `Resets in ${days}d ${hours}h`;
  if (hours > 0) return `Resets in ${hours}h ${mins}m`;
  return `Resets in ${mins}m`;
}

function row(id: string, label: string, limit: ClaudeLimit | null, now: number): LimitRow | null {
  if (!limit) return null;
  const ratio = Math.min(1, limit.utilization / 100);
  return {
    id,
    label,
    ratio,
    percent: `${Math.round(limit.utilization)}%`,
    reset: resetLabel(limit.resetsAt, now),
    tone: limitTone(ratio),
  };
}

export function accountLimitsView(account: ClaudeAccountLimits, name: string, now: number): AccountLimitsView {
  const rows = [
    row("session", "5-hour session", account.session, now),
    row("weekly", "Weekly", account.weekly, now),
    row("weeklyOpus", "Weekly Opus", account.weeklyOpus, now),
    row("weeklySonnet", "Weekly Sonnet", account.weeklySonnet, now),
  ].filter((item): item is LimitRow => item !== null);
  return { accountId: account.accountId, name, rows, error: rows.length === 0 ? account.error : null };
}
