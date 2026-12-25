import { ApiError } from "@tesseract/client";
import type { AgentRun, AgentRunBrainContext, BrainContext, BrainSource, Project } from "@tesseract/protocol";

import type { Tone } from "@/lib/tone";

import { BRAIN_COPY } from "./content";

export type BrainSection = { key: string; projectId: string | null; title: string; data: BrainContext[] };

type ProjectName = (projectId: string | null) => string | null;

export const isNotFound = (error: unknown): boolean => error instanceof ApiError && error.status === 404;

export const isWriting = ({ state }: Pick<BrainContext, "state">): boolean => state === "writing";

/** One that is being updated still has its earlier text. */
export const hasText = ({ characters }: Pick<BrainContext, "characters">): boolean => characters > 0;

export const canRefresh = ({ state, sourceRunId, sourceSessionId }: BrainContext): boolean =>
  state !== "writing" && Boolean(sourceRunId ?? sourceSessionId);

const byLastChange = (a: BrainContext, b: BrainContext) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt);

export function searchContexts(contexts: readonly BrainContext[], query: string, projectName: ProjectName): BrainContext[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = contexts.filter(({ title, summary, projectId }) => {
    const text = `${title} ${summary} ${projectId ?? ""} ${projectName(projectId) ?? BRAIN_COPY.general}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  return found.sort(byLastChange);
}

/** Contexts per project, the one with the latest change first; those without a project come last. */
export function groupContexts(contexts: readonly BrainContext[], projectName: ProjectName): BrainSection[] {
  const groups = new Map<string | null, BrainContext[]>();
  for (const context of [...contexts].sort(byLastChange)) {
    const group = groups.get(context.projectId);
    if (group) group.push(context);
    else groups.set(context.projectId, [context]);
  }
  const sections = [...groups].map(([projectId, data]) => ({
    key: projectId === null ? "general" : `project-${projectId}`,
    projectId,
    title: projectName(projectId) ?? BRAIN_COPY.general,
    data,
  }));
  return [...sections.filter(({ projectId }) => projectId !== null), ...sections.filter(({ projectId }) => projectId === null)];
}

export function contextBadge(context: BrainContext): { label: string; tone: Tone } | null {
  if (context.state === "writing") return { label: hasText(context) ? BRAIN_COPY.updating : BRAIN_COPY.writing, tone: "info" };
  if (context.state === "failed") return { label: BRAIN_COPY.failedState, tone: "danger" };
  return context.error ? { label: BRAIN_COPY.updateFailedState, tone: "warning" } : null;
}

export const contextDetail = (context: BrainContext): string =>
  (context.state === "writing" ? null : context.error) || context.summary || (hasText(context) ? "" : BRAIN_COPY.empty);

/** The chat a composer belongs to, as far as the brain cares. */
export type BrainChat = {
  /** What a summary is made of; null while the next message starts another chat. */
  source: BrainSource | null;
  runIds: readonly string[];
  sessionIds: readonly string[];
  /** Contexts the agent already has. */
  used: readonly AgentRunBrainContext[];
};

const uniqueById = (contexts: readonly AgentRunBrainContext[]): AgentRunBrainContext[] => [...new Map(contexts.map((context) => [context.id, context])).values()];

export const usedContexts = (turns: readonly Pick<AgentRun, "brainContexts">[]): AgentRunBrainContext[] =>
  uniqueById(turns.flatMap(({ brainContexts }) => brainContexts ?? []));

/** `turns` may reach back into the chat this one was forked from: the agent has those contexts, but what was written from there is not this chat's. */
export function brainChatOf(turns: readonly AgentRun[]): BrainChat | null {
  const newest = turns.at(-1);
  if (!newest) return null;
  const start = turns.findLastIndex((turn) => Boolean(turn.forkedFromRunId ?? turn.forkedFromSessionId));
  const own = turns.slice(Math.max(start, 0));
  return {
    source: { runId: newest.id },
    runIds: own.map(({ id }) => id),
    sessionIds: [...new Set(own.flatMap(({ sessionId }) => (sessionId ? [sessionId] : [])))],
    used: usedContexts(turns),
  };
}

export const isFromChat = ({ sourceRunId, sourceSessionId }: BrainContext, { runIds, sessionIds }: BrainChat): boolean =>
  (sourceRunId !== null && runIds.includes(sourceRunId)) || (sourceSessionId !== null && sessionIds.includes(sourceSessionId));

/** Contexts this chat can be worked into: those it used or that were written from it. */
export function updatableContexts(contexts: readonly BrainContext[], chat: BrainChat): BrainContext[] {
  const used = new Set(chat.used.map(({ id }) => id));
  return contexts.filter((context) => used.has(context.id) || isFromChat(context, chat));
}

export const confidentialProjectIds = (projects: readonly Project[] | undefined): ReadonlySet<string> =>
  new Set((projects ?? []).filter(({ confidential }) => confidential).map(({ id }) => id));
