import type { AgentRun, AgentRunEvent, Upload } from "@tesseract/protocol";
import { RUN_SUMMARY, TEXT_JOINER, TIMELINE_EVENT_KINDS } from "./constants";

export type TimelineItemKind = "prompt" | "text" | "activity" | "tool" | "thinking" | "system" | "outcome";
export type TimelineToolStatus = "pending" | "ok" | "error" | "unknown";

export interface TimelineItem {
  key: string;
  kind: TimelineItemKind;
  text: string;
  tool: string;
  result: string | null;
  status: TimelineToolStatus;
  state: string;
  error: string | null;
  attachments: readonly Upload[];
  /** An activity's tool calls and notes, in order. */
  steps: readonly TimelineItem[];
  startedAt: string | null;
  /** `null` while Claude is still working on an activity. */
  endedAt: string | null;
}

export type EventLog = ReadonlyMap<number, AgentRunEvent>;

export const EMPTY_EVENT_LOG: EventLog = new Map();

const NO_ATTACHMENTS: readonly Upload[] = [];
const NO_STEPS: readonly TimelineItem[] = [];

export function timelineItem(key: string, kind: TimelineItemKind, fields: Partial<Omit<TimelineItem, "key" | "kind">> = {}): TimelineItem {
  return {
    key,
    kind,
    text: "",
    tool: "",
    result: null,
    status: "unknown",
    state: "",
    error: null,
    attachments: NO_ATTACHMENTS,
    steps: NO_STEPS,
    startedAt: null,
    endedAt: null,
    ...fields,
  };
}

function isTimelineEvent(event: AgentRunEvent): boolean {
  return Number.isInteger(event.seq) && (TIMELINE_EVENT_KINDS as readonly string[]).includes(event.kind);
}

function sameEvent(a: AgentRunEvent, b: AgentRunEvent): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function addEvents(log: EventLog, events: readonly AgentRunEvent[]): EventLog {
  let next: Map<number, AgentRunEvent> | null = null;
  for (const event of events) {
    if (!isTimelineEvent(event)) continue;
    const current = (next ?? log).get(event.seq);
    if (current && sameEvent(current, event)) continue;
    next ??= new Map(log);
    next.set(event.seq, event);
  }
  return next ?? log;
}

export function orderedEvents(log: EventLog): AgentRunEvent[] {
  return [...log.keys()].sort((a, b) => a - b).map((seq) => log.get(seq)!);
}

export function isRunSummary(event: AgentRunEvent): boolean {
  return event.kind === "system" && RUN_SUMMARY.test(event.text ?? "");
}

/**
 * The prompt, then Claude's replies with the tool calls and notes between two replies folded into one
 * activity; a running run always ends on a live activity, a final one on its outcome.
 */
export function buildTimeline(run: AgentRun | null, events: readonly AgentRunEvent[]): TimelineItem[] {
  const items: TimelineItem[] = [];
  if (run) items.push(timelineItem("prompt", "prompt", { text: run.prompt ?? "", attachments: run.attachments ?? NO_ATTACHMENTS, startedAt: run.startedAt }));
  const running = run?.state === "running";
  let since = run?.startedAt ?? null;
  let after = 0;
  let steps: TimelineItem[] | null = null;
  let openTools: number[] = [];
  let lastTs: string | null = null;

  const close = (endedAt: string | null) => {
    if (!steps) return;
    const activity = items[items.length - 1]!;
    for (const index of openTools) if (!running) steps[index] = { ...steps[index]!, result: null, status: "unknown" };
    items[items.length - 1] = { ...activity, steps, endedAt };
    steps = null;
    openTools = [];
  };
  const open = (): TimelineItem[] => {
    if (steps) return steps;
    items.push(timelineItem(`activity-${after}`, "activity", { startedAt: since }));
    steps = [];
    return steps;
  };

  for (const event of events) {
    if (isRunSummary(event)) continue;
    if (event.kind === "text") {
      const text = event.text ?? "";
      if (!text.trim()) continue;
      close(event.ts);
      const previous = items[items.length - 1];
      if (previous?.kind === "text") items[items.length - 1] = { ...previous, text: `${previous.text}${TEXT_JOINER}${text}` };
      else items.push(timelineItem(`text-${event.seq}`, "text", { text }));
      since = event.ts;
      after = event.seq;
      continue;
    }
    if (event.kind === "system" && !(event.text ?? "").trim()) continue;
    const list = open();
    lastTs = event.ts;
    if (event.kind === "tool_use") {
      openTools.push(list.length);
      list.push(timelineItem(`tool-${event.seq}`, "tool", { text: event.summary ?? "", tool: event.tool ?? "", status: "pending" }));
    } else if (event.kind === "tool_result") {
      const status: TimelineToolStatus = event.isError ? "error" : "ok";
      const name = event.tool ?? "";
      const position = openTools.findIndex((index) => !name || list[index]?.tool === name);
      if (position === -1) {
        list.push(timelineItem(`result-${event.seq}`, "tool", { tool: name, result: event.summary ?? "", status }));
        continue;
      }
      const [index] = openTools.splice(position, 1);
      list[index!] = { ...list[index!]!, result: event.summary ?? "", status };
    } else if (event.kind === "thinking") {
      list.push(timelineItem(`thinking-${event.seq}`, "thinking", { text: (event.text ?? "").trim() }));
    } else if (event.kind === "system") {
      list.push(timelineItem(`system-${event.seq}`, "system", { text: (event.text ?? "").trim() }));
    }
  }

  if (running) {
    open();
    close(null);
  } else close(run?.endedAt ?? lastTs ?? since);

  if (run && !running) {
    const lastText = [...items].reverse().find((entry) => entry.kind === "text")?.text ?? "";
    const result = (run.result ?? "").trim();
    const extra = result && !lastText.includes(result) && result !== (run.error ?? "").trim() ? result : "";
    items.push(timelineItem(`outcome-${run.state}`, "outcome", { text: extra, result: result || lastText || null, state: run.state, error: run.error, startedAt: run.startedAt, endedAt: run.endedAt }));
  }
  return items;
}

export function firstTextKey(items: readonly TimelineItem[]): string | null {
  return items.find((entry) => entry.kind === "text")?.key ?? null;
}
