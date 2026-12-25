import {
  isFinalBuildState,
  isFinalProcessState,
  truncateText,
  type AgentRun,
  type AgentRunEvent,
  type BuildJob,
  type ClaudeLimit,
  type ClaudeLimits,
  type ClaudeSession,
  type InboxItem,
  type ProcessInfo,
  type Project,
  type UsageReport,
} from "@tesseract/protocol";

import type {
  WidgetChat,
  WidgetChatState,
  WidgetDay,
  WidgetGauge,
  WidgetLimit,
  WidgetSnapshot,
  WidgetTask,
} from "@/modules/tesseract-island";

import { limitTone } from "@/features/analytics/utils/limits";
import { buildConversations, type Conversation } from "@/features/chats/utils/conversations";
import { conversationOrigin } from "@/features/chats/utils/describe";
import { projectLabel, projectNames } from "@/features/chats/utils/sessions";
import { formatTokens } from "@/features/home/utils/tokens";
import { dailyTotals, latestDay } from "@/features/home/utils/usage";
import { islandRuns, projectNameOf } from "@/features/island/utils/state";
import { capitalize, formatBytes, splitBytes } from "@/features/sandbox/utils/format";
import { buildTargetLabel } from "@/features/sandbox/utils/labels";
import { sampleValue, type MetricKey, type MetricSample } from "@/features/sandbox/utils/metrics";
import { clampProgress } from "@/lib/progress";

import { WIDGET_CHAT_LIMIT, WIDGET_COPY, WIDGET_HISTORY_POINTS, WIDGET_TASK_LIMIT, WIDGET_TITLE_MAX } from "./constants";
import { buildLink, chatLink, machineLink, runLink } from "./links";

export type WidgetSources = {
  machine: string;
  palettes: WidgetSnapshot["palettes"];
  runs?: readonly AgentRun[];
  events?: Readonly<Record<string, AgentRunEvent[]>>;
  processes?: readonly ProcessInfo[];
  builds?: readonly BuildJob[];
  projects?: readonly Project[];
  sessions?: readonly ClaudeSession[];
  inbox?: readonly InboxItem[];
  usage?: UsageReport;
  limits?: ClaudeLimits;
  samples?: readonly MetricSample[];
  now?: number;
};

const oneLine = (text: string) => truncateText(text.replace(/\s+/g, " ").trim(), WIDGET_TITLE_MAX);

const round = (ratio: number) => Math.round(clampProgress(ratio) * 100) / 100;

export function widgetTasks({ runs, events, processes = [], builds = [], projects = [] }: Omit<WidgetSources, "machine" | "palettes">): WidgetTask[] {
  return [
    ...islandRuns(runs, projects, events).map((run) => ({
      id: run.id,
      title: oneLine(run.title),
      project: run.project,
      detail: oneLine(run.waiting ? (run.question?.text ?? WIDGET_COPY.waiting) : (run.step ?? run.reply ?? WIDGET_COPY.working)),
      startedAt: run.startedAt,
      waiting: run.waiting === true,
      progress: null,
      link: runLink(run.id),
    })),
    ...builds
      .filter((build) => !isFinalBuildState(build.state))
      .map((build) => ({
        id: build.id,
        title: `Build ${buildTargetLabel(build.target)}`,
        project: projectNameOf(build.projectId, projects),
        detail: build.state === "queued" ? WIDGET_COPY.queued : build.stage ? capitalize(build.stage) : WIDGET_COPY.running,
        startedAt: build.startedAt,
        waiting: false,
        progress: build.progress === null ? null : round(build.progress),
        link: buildLink(build.id),
      })),
    ...processes
      .filter((process) => !isFinalProcessState(process.state))
      .map((process) => ({
        id: process.id,
        title: oneLine(process.name),
        project: projectNameOf(process.projectId, projects),
        detail: WIDGET_COPY.running,
        startedAt: null,
        waiting: false,
        progress: null,
        link: machineLink(),
      })),
  ];
}

function chatState({ attention, state, runId }: Conversation, asking: ReadonlySet<string>): WidgetChatState {
  if (attention || (runId !== null && asking.has(runId))) return "attention";
  return state === "cancelled" ? "idle" : state;
}

export function widgetChats({ sessions, runs, inbox, projects }: Pick<WidgetSources, "sessions" | "runs" | "inbox" | "projects">): WidgetChat[] {
  const names = projectNames(projects);
  const asking = new Set((runs ?? []).filter((run) => run.pendingQuestion).map((run) => run.id));
  return buildConversations({ sessions, runs, inbox })
    .slice(0, WIDGET_CHAT_LIMIT)
    .map((chat) => ({
      id: chat.id,
      title: oneLine(chat.title),
      place: conversationOrigin(chat, (id) => projectLabel(id, names)),
      state: chatState(chat, asking),
      updatedAt: chat.updatedAt,
      link: chatLink(chat.target),
    }));
}

const LIMIT_WINDOWS = ["session", "weekly", "weeklyOpus", "weeklySonnet"] as const;

function widgetLimit(id: (typeof LIMIT_WINDOWS)[number], limit: ClaudeLimit | null): WidgetLimit[] {
  if (!limit) return [];
  const ratio = round(limit.utilization / 100);
  return [{ id, label: WIDGET_COPY[id], ratio, tone: limitTone(ratio), resetsAt: limit.resetsAt }];
}

/** The plan windows of the account closest to a limit, which is the one worth watching. */
export function widgetLimits(limits: ClaudeLimits | undefined): WidgetLimit[] {
  const accounts = (limits?.accounts ?? []).map((account) => LIMIT_WINDOWS.flatMap((id) => widgetLimit(id, account[id])));
  const peak = (rows: WidgetLimit[]) => Math.max(-1, ...rows.map((row) => row.ratio));
  return accounts.reduce<WidgetLimit[]>((best, rows) => (peak(rows) > peak(best) ? rows : best), []);
}

/** "7.2 / 16 GB", or both units when they differ. */
function usedOfTotal(used: number, total: number): string {
  const part = splitBytes(used);
  return `${part.unit === splitBytes(total).unit ? part.value : formatBytes(used)} / ${formatBytes(total)}`;
}

export function widgetGauges(sample: MetricSample | undefined): WidgetGauge[] {
  if (!sample) return [];
  const gauge = (id: WidgetGauge["id"], key: MetricKey, detail: string): WidgetGauge[] => {
    const value = sampleValue(sample, key);
    return value === null ? [] : [{ id, label: WIDGET_COPY[id], ratio: round(value), detail }];
  };
  return [
    ...gauge("cpu", "load1", `${sample.cores} cores`),
    ...gauge("memory", "memory", usedOfTotal(sample.memUsed, sample.memTotal)),
    ...gauge("disk", "disk", usedOfTotal(sample.diskUsed, sample.diskTotal)),
  ];
}

/** Averages the readings into at most `points` steps, so the line keeps its shape at widget size. */
export function widgetHistory(samples: readonly MetricSample[] = [], points = WIDGET_HISTORY_POINTS): number[] {
  const values = samples.map((sample) => sampleValue(sample, "load1") ?? 0);
  if (values.length <= points) return values.map(round);
  return Array.from({ length: points }, (_, index) => {
    const slice = values.slice(Math.floor((index * values.length) / points), Math.floor(((index + 1) * values.length) / points));
    return round(slice.reduce((sum, value) => sum + value, 0) / slice.length);
  });
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"] as const;

function widgetDays(report: UsageReport | undefined): WidgetDay[] {
  const days = dailyTotals(report);
  const max = Math.max(0, ...days.map((day) => day.tokens));
  return days.map((day) => ({
    label: WEEKDAYS[new Date(`${day.date}T00:00:00Z`).getUTCDay()],
    ratio: max > 0 ? round(day.tokens / max) : 0,
  }));
}

export function widgetSnapshot({ machine, palettes, now = Date.now(), ...sources }: WidgetSources): WidgetSnapshot {
  const tasks = widgetTasks(sources);
  const today = latestDay(sources.usage);
  return {
    version: 1,
    updatedAt: new Date(now).toISOString(),
    machine,
    palettes,
    tasks: tasks.slice(0, WIDGET_TASK_LIMIT),
    taskCount: tasks.length,
    chats: widgetChats(sources),
    limits: widgetLimits(sources.limits),
    gauges: widgetGauges(sources.samples?.at(-1)),
    cpuHistory: widgetHistory(sources.samples),
    usage: {
      tokensToday: formatTokens(today.tokens),
      tokensWeek: formatTokens(sources.usage?.totals.totalTokens ?? 0),
      sessionsToday: today.sessions,
      messagesToday: today.messages,
      days: widgetDays(sources.usage),
    },
  };
}

/** Everything but the timestamp. */
export function widgetSignature({ updatedAt: _updatedAt, ...rest }: WidgetSnapshot): string {
  return JSON.stringify(rest);
}
