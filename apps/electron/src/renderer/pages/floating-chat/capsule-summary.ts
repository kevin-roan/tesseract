import type { AgentRun } from "@tesseract/protocol";
import { elapsedSeconds, formatClock, pluralize } from "../../features/agents/format";
import { isFinal } from "../../features/agents/model";
import { CAPSULE_LABELS } from "./labels";

export interface CapsuleSummary {
  /** The one short value the capsule shows. */
  value: string;
  tone: "idle" | "working" | "waiting";
}

/** What is going on, in the order it needs the user: a question, running work, an unsent draft. */
export function capsuleSummary(runs: readonly AgentRun[], hasDraft: boolean, now: number): CapsuleSummary {
  const live = runs.filter((run) => !isFinal(run));
  if (live.some((run) => run.pendingQuestion)) return { value: CAPSULE_LABELS.waiting, tone: "waiting" };
  const [run] = live;
  if (run) return { value: live.length > 1 ? pluralize(live.length, CAPSULE_LABELS.task) : formatClock(elapsedSeconds(run.startedAt, null, now) ?? 0), tone: "working" };
  return { value: hasDraft ? CAPSULE_LABELS.draft : CAPSULE_LABELS.chat, tone: "idle" };
}
