import { FINAL_VERDICT_STATES, type Verdict, type VerdictChatStatus, type VerdictState } from "@tesseract/protocol";

import type { Tone } from "@/lib/tone";

import { VERDICT_COPY } from "./content";
import { verdictStateMeta } from "./status";

export type VerdictProgress = {
  total: number;
  finished: number;
  running: number;
  attention: number;
  failed: number;
  succeeded: number;
  /** 0 to 1. */
  fraction: number;
  label: string;
  tone: Tone;
};

const FINISHED: readonly VerdictChatStatus[] = ["succeeded", "failed", "cancelled"];

export const isFinishedChat = (status: VerdictChatStatus): boolean => FINISHED.includes(status);

export const isActiveVerdict = (verdict: Pick<Verdict, "state">): boolean =>
  !(FINAL_VERDICT_STATES as readonly VerdictState[]).includes(verdict.state);

export function verdictProgress(verdict: Pick<Verdict, "chats" | "state">): VerdictProgress {
  const count = (status: VerdictChatStatus) => verdict.chats.filter((chat) => chat.status === status).length;
  const total = verdict.chats.length;
  const finished = verdict.chats.filter((chat) => isFinishedChat(chat.status)).length;
  const attention = count("attention");
  const failed = count("failed");
  const tone: Tone = attention > 0 ? "warning" : failed > 0 ? "danger" : verdictStateMeta(verdict.state).tone;
  return {
    total,
    finished,
    running: count("running"),
    attention,
    failed,
    succeeded: count("succeeded"),
    fraction: total === 0 ? 0 : finished / total,
    label: VERDICT_COPY.progress(finished, total),
    tone,
  };
}

/** One line under the progress: who needs the user first, then failures, else the verdict's state. */
export function verdictSummary(verdict: Pick<Verdict, "chats" | "state">): string {
  const progress = verdictProgress(verdict);
  if (progress.attention > 0) return VERDICT_COPY.attention(progress.attention);
  if (progress.failed > 0 && isActiveVerdict(verdict)) return VERDICT_COPY.failures(progress.failed);
  return verdictStateMeta(verdict.state).label;
}

/** How many chats a retry starts again; none while the verdict is active. */
export const retryableChats = (verdict: Pick<Verdict, "chats" | "state">): number =>
  isActiveVerdict(verdict) ? 0 : verdict.chats.filter((chat) => chat.status === "failed" || chat.status === "cancelled").length;

/** The controller goes on from the first follow-up that did not succeed. */
export function runLabel({ state, actionResults }: Pick<Verdict, "state" | "actionResults">): string {
  if (state === "watching") return VERDICT_COPY.runNow;
  if (actionResults.every((result) => result.state === "succeeded")) return VERDICT_COPY.runAgain;
  return actionResults.some((result) => result.state === "failed") ? VERDICT_COPY.retryActions : VERDICT_COPY.runAnyway;
}

/** Why a failed verdict failed; null for any other. */
export function failureReason(verdict: Pick<Verdict, "state" | "chats" | "actionResults">): string | null {
  if (verdict.state !== "failed") return null;
  const step = verdict.actionResults.findIndex((result) => result.state === "failed");
  if (step >= 0) return VERDICT_COPY.failedStep(step + 1);
  const chats = retryableChats(verdict);
  return chats > 0 ? VERDICT_COPY.failedChats(chats, verdict.actionResults.length > 0) : null;
}

export function sortVerdicts(verdicts: readonly Verdict[]): Verdict[] {
  return [...verdicts].sort((a, b) => Number(isActiveVerdict(b)) - Number(isActiveVerdict(a)) || b.updatedAt.localeCompare(a.updatedAt));
}

export const activeVerdicts = (verdicts: readonly Verdict[]): Verdict[] => sortVerdicts(verdicts.filter(isActiveVerdict));
