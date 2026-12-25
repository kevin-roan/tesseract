import type { ClaudeAccountLimits, ClaudeAccountList, ClaudeLimit, ClaudeLimits } from "@tesseract/protocol";
import type { Tone } from "../../theme/colors";
import { LIMIT_DANGER, LIMIT_KEYS, LIMIT_WARNING, PERCENT_SCALE, TIME_S, type LimitKey } from "./constants";
import { clamp01, formatUptime, parseIso, percentLabel } from "./format";
import { PLAN_LIMIT_LABELS as L } from "./labels";

export interface PlanLimitItem {
  id: LimitKey;
  label: string;
  /** 0-1, clamped. */
  progress: number;
  percent: string;
  reset: string;
  tone: Tone;
}

export interface AccountPlanLimits {
  accountId: string;
  name: string;
  items: PlanLimitItem[];
}

export function limitTone(progress: number): Tone {
  if (progress >= LIMIT_DANGER) return "danger";
  return progress >= LIMIT_WARNING ? "warning" : "success";
}

export function resetLabel(resetsAt: string | null, nowS: number): string {
  const moment = parseIso(resetsAt);
  if (moment === null) return L.notStarted;
  const minutes = Math.round((moment - nowS) / TIME_S.minute);
  return minutes < 1 ? L.resetsNow : L.resetsIn(formatUptime(minutes * TIME_S.minute));
}

function limitItem(id: LimitKey, limit: ClaudeLimit, nowS: number): PlanLimitItem {
  const used = limit.utilization / PERCENT_SCALE;
  const progress = clamp01(used);
  return { id, label: L.windows[id], progress, percent: percentLabel(used), reset: resetLabel(limit.resetsAt, nowS), tone: limitTone(progress) };
}

function limitItems(account: ClaudeAccountLimits, nowS: number): PlanLimitItem[] {
  return LIMIT_KEYS.flatMap((key) => {
    const limit = account[key];
    return limit ? [limitItem(key, limit, nowS)] : [];
  });
}

export interface AccountUsage {
  items: PlanLimitItem[];
  /** Shown instead of the limits when there are none. */
  message: string | null;
}

export function accountUsage(limits: ClaudeLimits, accountId: string, nowS: number): AccountUsage {
  const account = limits.accounts.find((entry) => entry.accountId === accountId);
  const items = account ? limitItems(account, nowS) : [];
  return { items, message: items.length > 0 ? null : (account?.error ?? L.none) };
}

/** Accounts without any reported limit (no subscription login, failed lookup) are left out. */
export function planLimits(limits: ClaudeLimits, accounts: ClaudeAccountList | undefined, nowS: number): AccountPlanLimits[] {
  return limits.accounts
    .map((entry) => {
      const profile = accounts?.accounts.find((account) => account.id === entry.accountId)?.account;
      return { accountId: entry.accountId, name: profile?.email ?? profile?.displayName ?? entry.accountId, items: limitItems(entry, nowS) };
    })
    .filter((account) => account.items.length > 0);
}
