import { AGENT_RUN_MODELS, type AgentRun, type AgentRunEvent, type AgentRunModel } from "@tesseract/protocol";

import { isRunSummary } from "./messages";

/** `order` sorts blocks for entrance animations; an activity keeps its key from live to done. */
export type TranscriptText = { kind: "text"; key: string; order: number; event: Extract<AgentRunEvent, { kind: "text" }> };

/** Claude's tool calls and notes between two replies, shown folded as "Worked for 2m". */
export type TranscriptActivity = {
  kind: "activity";
  key: string;
  order: number;
  events: AgentRunEvent[];
  startedAt: string;
  /** `null` while Claude is still working on it. */
  endedAt: string | null;
  /** Background shells still running while this activity is live, e.g. a dev server Claude started. */
  shells: number;
};

export type TranscriptBlock = TranscriptText | TranscriptActivity;

export type TranscriptOptions = {
  startedAt: string;
  endedAt: string | null;
  running: boolean;
  /** Background shells still running in the run. */
  shells?: number;
};

/** Folds a run's events into replies and the activity between them; a running run always ends on a live activity. */
export function toTranscript(events: AgentRunEvent[], { startedAt, endedAt, running, shells = 0 }: TranscriptOptions): TranscriptBlock[] {
  const blocks: TranscriptBlock[] = [];
  let since = startedAt;
  let after = 0;
  let activity: TranscriptActivity | null = null;
  const open = (): TranscriptActivity => ({
    kind: "activity",
    key: `activity-${after}`,
    order: after + 0.5,
    events: [],
    startedAt: since,
    endedAt: null,
    shells: 0,
  });

  for (const event of events) {
    if (isRunSummary(event)) continue;
    if (event.kind === "text") {
      if (activity) activity.endedAt = event.ts;
      activity = null;
      blocks.push({ kind: "text", key: `text-${event.seq}`, order: event.seq, event });
      since = event.ts;
      after = event.seq;
      continue;
    }
    if (!activity) {
      activity = open();
      blocks.push(activity);
    }
    activity.events.push(event);
  }

  if (activity) activity.endedAt = running ? null : (endedAt ?? activity.events.at(-1)?.ts ?? since);
  else if (running) blocks.push((activity = open()));
  if (activity && running) activity.shells = shells;
  return blocks;
}

/** An activity only ever grows at its end, so its length and times say whether it changed. */
export const sameActivity = (a: TranscriptActivity, b: TranscriptActivity): boolean =>
  a === b ||
  (a.key === b.key &&
    a.startedAt === b.startedAt &&
    a.endedAt === b.endedAt &&
    a.shells === b.shells &&
    a.events.length === b.events.length &&
    a.events.at(-1) === b.events.at(-1));

/** "00:04", "12:30", "1:02:03". */
export function formatTimer(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  const pad = (value: number) => value.toString().padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`;
}

/** The last thing Claude did, for the line under a live activity. */
export function activityLine(events: AgentRunEvent[]): string | null {
  const event = events.at(-1);
  if (!event || event.kind === "text") return null;
  if (event.kind === "system") return event.text;
  if (event.kind === "thinking") return "Thinking";
  return event.tool ? `${event.tool} · ${event.summary}` : event.summary;
}

const MODEL_PATTERN = /\bmodel (claude-[a-z0-9.-]+)/i;

function sessionModelId(events: AgentRunEvent[]): string | null {
  for (const event of events) {
    if (event.kind !== "system") continue;
    const id = MODEL_PATTERN.exec(event.text)?.[1];
    if (id) return id;
  }
  return null;
}

/** "claude-opus-5-5" → "opus", the picker alias of the model the session runs on. */
export function modelFamily(events: AgentRunEvent[]): AgentRunModel | null {
  const family = sessionModelId(events)?.replace(/^claude-/, "").split("-")[0];
  return family && (AGENT_RUN_MODELS as readonly string[]).includes(family) ? (family as AgentRunModel) : null;
}

/** The model a follow-up starts with. A Claude session may have moved off the alias it was started with; other models are kept as picked. */
export function continuedModel(run: Pick<AgentRun, "agent" | "model">, events: AgentRunEvent[]): string | null {
  const aliased = run.model === null || (AGENT_RUN_MODELS as readonly string[]).includes(run.model);
  return (run.agent === "claude" && aliased ? modelFamily(events) : null) ?? run.model;
}

/** "claude-opus-5-5" → "Opus 5.5", from the controller's "Session started (model …)" line. */
export function modelLabel(events: AgentRunEvent[]): string | null {
  const id = sessionModelId(events);
  if (!id) return null;
  const [family, ...parts] = id.replace(/^claude-/, "").split("-").filter((part) => !/^\d{8}$/.test(part));
  if (!family) return null;
  const version = parts.join(".");
  const name = family.charAt(0).toUpperCase() + family.slice(1);
  return version ? `${name} ${version}` : name;
}
