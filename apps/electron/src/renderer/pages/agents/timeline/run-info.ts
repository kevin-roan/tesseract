import type { AgentRun, AgentRunUsage } from "@tesseract/protocol";
import { compactNumber, elapsedSeconds, formatDuration, formatTokens, joinMeta, nowSeconds } from "../../../features/agents/format";
import { previousRun, stateLabel } from "../../../features/agents/model";
import { ACTIVITY_LABELS, BRIEF_LABELS, USAGE_PARTS } from "./labels";
import type { TimelineItem } from "./model";

export { formatBytes } from "../../../features/agents/format";
export {
  chatTitle,
  isFinal,
  plainText,
  previousRun,
  projectName,
  runDuration,
  runTitle,
  runTotalTokens as totalTokens,
  shortId,
  stateLabel,
  stateTone,
} from "../../../features/agents/model";
export type { ProjectNames as NameLookup } from "../../../features/agents/model";

export function isRunning(run: Pick<AgentRun, "state"> | null | undefined): boolean {
  return run?.state === "running";
}

/** Earlier turns of the chat, oldest first. */
export function earlierRuns(run: AgentRun, runs: readonly AgentRun[]): AgentRun[] {
  const turns: AgentRun[] = [];
  const seen = new Set([run.id]);
  for (let previous = previousRun(run, runs); previous && !seen.has(previous.id); previous = previousRun(previous, runs)) {
    seen.add(previous.id);
    turns.unshift(previous);
  }
  return turns;
}

/** "9:41am". */
export function formatClock(iso: string | null | undefined): string {
  const date = new Date(iso ?? "");
  if (Number.isNaN(date.getTime())) return "";
  const hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, "0");
  return `${hours % 12 === 0 ? 12 : hours % 12}:${minutes}${hours < 12 ? "am" : "pm"}`;
}

/** "00:04", "12:30", "1:02:03". */
export function formatTimer(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const pad = (value: number) => value.toString().padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(total % 60)}` : `${pad(minutes)}:${pad(total % 60)}`;
}

function usageBreakdown(usage: AgentRunUsage | null): string | null {
  if (!usage) return null;
  const shown = USAGE_PARTS.filter(({ key }) => usage[key] > 0).map(({ key, label }) => `${compactNumber(usage[key])} ${label}`);
  return shown.length > 0 ? shown.join(" · ") : null;
}

/** "Done in 4m 16s · 720k tokens · 12k in · 3k out", the line under a finished run. */
export function runBrief(run: AgentRun, now: number = nowSeconds()): string {
  const seconds = elapsedSeconds(run.startedAt, run.endedAt, now);
  const outcome = seconds === null ? stateLabel(run.state) : `${stateLabel(run.state)}${BRIEF_LABELS.in}${formatDuration(seconds)}`;
  return joinMeta(outcome, formatTokens(run.usage?.totalTokens), usageBreakdown(run.usage));
}

/** The last thing Claude did, for the line under a live activity. */
export function activityLine(steps: readonly TimelineItem[]): string | null {
  const step = steps.at(-1);
  if (!step) return null;
  if (step.kind === "thinking") return ACTIVITY_LABELS.thought;
  if (step.kind === "system") return step.text;
  const summary = step.text || step.result || "";
  return step.tool ? joinMeta(step.tool, summary) : summary;
}

export interface ActivitySummary {
  active: boolean;
  title: string;
  value: string | null;
  line: string | null;
}

/** "Working 00:04" while live, "Worked for 6m" once done, "3 steps" when it took no time. */
export function activitySummary(activity: TimelineItem, now: number = nowSeconds()): ActivitySummary {
  const active = activity.endedAt === null;
  const seconds = elapsedSeconds(activity.startedAt, activity.endedAt, now) ?? 0;
  const steps = activity.steps.length;
  if (active) return { active, title: ACTIVITY_LABELS.working, value: formatTimer(seconds), line: activityLine(activity.steps) ?? ACTIVITY_LABELS.ready };
  if (seconds >= 1) return { active, title: ACTIVITY_LABELS.worked, value: formatDuration(seconds), line: null };
  return { active, title: ACTIVITY_LABELS.steps(steps), value: null, line: null };
}
