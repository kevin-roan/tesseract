import { ApiError } from "@tesseract/client";
import type { AgentRun, BrainContext, BrainContextDetail, UpdateBrainContext } from "@tesseract/protocol";
import type { RecordStatus } from "../../components/RecordRow";
import type { Tone } from "../../theme/colors";
import { BRAIN_CONTENT_LIMIT, BRAIN_FIELDS, BRAIN_MAX_PICKS, BRAIN_TITLE_LIMIT, NOT_FOUND_STATUS } from "./constants";
import { BRAIN_LABELS, BRAIN_PROBLEMS, BRAIN_TOASTS } from "./labels";
import type { BrainChat, BrainDraftPick, BrainEdit, BrainField, BrainForm, BrainGroup, BrainPick, BrainWork } from "./types";

type Names = Readonly<Record<string, string>>;

export const isNotFound = (error: unknown): boolean => error instanceof ApiError && error.status === NOT_FOUND_STATUS;

export const toPick = ({ id, title }: BrainPick): BrainPick => ({ id, title });

export function mergePicks(...lists: readonly (readonly BrainPick[])[]): BrainPick[] {
  const picks = new Map<string, BrainPick>();
  for (const pick of lists.flat()) picks.set(pick.id, toPick(pick));
  return [...picks.values()];
}

export function togglePick(picks: readonly BrainPick[], pick: BrainPick): BrainPick[] {
  return picks.some(({ id }) => id === pick.id) ? picks.filter(({ id }) => id !== pick.id) : [...picks, toPick(pick)];
}

export function upsertContext(contexts: readonly BrainContext[], context: BrainContext): BrainContext[] {
  return contexts.some(({ id }) => id === context.id) ? contexts.map((entry) => (entry.id === context.id ? context : entry)) : [context, ...contexts];
}

export function brainProjectName(projectId: string | null, names: Names): string {
  return projectId === null ? BRAIN_LABELS.general : (names[projectId] ?? projectId);
}

export function searchContexts(contexts: readonly BrainContext[], query: string, names: Names): BrainContext[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return contexts.filter((context) => {
    const text = `${context.title}\n${context.summary}\n${brainProjectName(context.projectId, names)}`.toLowerCase();
    return terms.every((term) => text.includes(term));
  });
}

const newestFirst = (a: BrainContext, b: BrainContext) => b.updatedAt.localeCompare(a.updatedAt);

/** One group per project by name, the contexts without a project last. */
export function groupContexts(contexts: readonly BrainContext[], names: Names): BrainGroup[] {
  const groups = new Map<string | null, BrainContext[]>();
  for (const context of [...contexts].sort(newestFirst)) groups.set(context.projectId, [...(groups.get(context.projectId) ?? []), context]);
  return [...groups]
    .map(([projectId, entries]) => ({ projectId, title: brainProjectName(projectId, names), contexts: entries }))
    .sort((a, b) => Number(a.projectId === null) - Number(b.projectId === null) || a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
}

export function splitByProject(contexts: readonly BrainContext[], projectId: string | null): { own: BrainContext[]; others: BrainContext[] } {
  const sorted = [...contexts].sort(newestFirst);
  return { own: sorted.filter((context) => context.projectId === projectId), others: sorted.filter((context) => context.projectId !== projectId) };
}

export const hasText = (context: Pick<BrainContext, "characters">): boolean => context.characters > 0;

export const canRefresh = (context: BrainContext): boolean => context.state !== "writing" && (context.sourceRunId !== null || context.sourceSessionId !== null);

function keptApart(context: BrainContext, projectId: string | null, confidential: ReadonlySet<string>): boolean {
  return context.projectId !== projectId && context.projectId !== null && confidential.has(context.projectId);
}

/** Why a context cannot go into a chat of `projectId`. */
export function contextProblem(context: BrainContext, projectId: string | null, confidential: ReadonlySet<string>): string | null {
  if (!hasText(context)) return context.state === "writing" ? BRAIN_PROBLEMS.writing : BRAIN_PROBLEMS.empty;
  return keptApart(context, projectId, confidential) ? BRAIN_PROBLEMS.confidential : null;
}

/** `contexts` is null until they are known. */
export function draftPicks(picks: readonly BrainPick[], contexts: readonly BrainContext[] | null, projectId: string | null, confidential: ReadonlySet<string>): BrainDraftPick[] {
  return picks.map((pick, index) => {
    const context = contexts?.find(({ id }) => id === pick.id);
    const problem = context ? contextProblem(context, projectId, confidential) : contexts ? BRAIN_PROBLEMS.deleted : null;
    return { id: pick.id, title: context?.title ?? pick.title, problem: problem ?? (index < BRAIN_MAX_PICKS ? null : BRAIN_PROBLEMS.limit(BRAIN_MAX_PICKS)) };
  });
}

/** `turns` are the runs on screen, oldest first; for a fork they begin with those of the chat it was copied from. */
export function brainChatOf(run: AgentRun, turns: readonly AgentRun[], hasSource: boolean): BrainChat {
  const all = [...turns.filter(({ id }) => id !== run.id), run];
  const own = all.slice(Math.max(0, all.findLastIndex((turn) => Boolean(turn.forkedFromSessionId))));
  return {
    source: hasSource ? { runId: run.id } : null,
    runIds: own.map(({ id }) => id),
    sessionIds: [...new Set(own.flatMap(({ sessionId, resumedSessionId }) => [sessionId, resumedSessionId]).filter((id): id is string => Boolean(id)))],
    projectId: run.projectId,
    used: mergePicks(...all.map(({ brainContexts }) => brainContexts ?? [])),
  };
}

const writtenFrom = ({ sourceRunId, sourceSessionId }: BrainContext, chat: BrainChat): boolean =>
  (sourceRunId !== null && chat.runIds.includes(sourceRunId)) || (sourceSessionId !== null && chat.sessionIds.includes(sourceSessionId));

/** Contexts the chat used or was saved to, which it can be worked into. */
export function updatableContexts(contexts: readonly BrainContext[], chat: BrainChat, confidential: ReadonlySet<string>): BrainContext[] {
  const used = new Set(chat.used.map(({ id }) => id));
  const apart = (context: BrainContext) =>
    context.projectId !== chat.projectId && [context.projectId, chat.projectId].some((id) => id !== null && confidential.has(id));
  return contexts.filter((context) => context.state !== "writing" && (used.has(context.id) || writtenFrom(context, chat)) && !apart(context));
}

/** The chat's first summary is still on its way. */
export function isSavingChat(contexts: readonly BrainContext[], chat: BrainChat): boolean {
  return contexts.some((context) => context.state === "writing" && !hasText(context) && writtenFrom(context, chat));
}

export function workOutcome({ state, title, error }: BrainContext, work: BrainWork): { message: string; tone: Tone } | null {
  if (state === "writing") return null;
  if (state === "failed" || error !== null) {
    const reason = error ?? BRAIN_LABELS.failed;
    return { message: work === "save" ? BRAIN_TOASTS.saveFailed(title, reason) : BRAIN_TOASTS.updateFailed(title, reason), tone: "danger" };
  }
  return { message: work === "save" ? BRAIN_TOASTS.saved(title) : BRAIN_TOASTS.updated(title), tone: "success" };
}

export const formOf = ({ title, projectId, content }: BrainForm): BrainForm => ({ title, projectId, content });

export const editedForm = (saved: BrainForm, edit: BrainEdit): BrainForm => ({ ...formOf(saved), ...edit.changes });

export function changedFields(saved: BrainForm, { changes }: BrainEdit): BrainField[] {
  return BRAIN_FIELDS.filter((field) => field in changes && changes[field] !== saved[field]);
}

export const isDirty = (edit: BrainEdit | undefined): boolean => edit !== undefined && changedFields(edit.base, edit).length > 0;

/** Changed fields whose saved value is no longer the one the user began with. */
export function conflictingFields(saved: BrainForm, edit: BrainEdit): BrainField[] {
  return changedFields(saved, edit).filter((field) => saved[field] !== edit.base[field]);
}

export const withoutFields = (changes: Partial<BrainForm>, fields: readonly BrainField[]): Partial<BrainForm> =>
  Object.fromEntries(Object.entries(changes).filter(([field]) => !fields.includes(field as BrainField)));

export function updateBody(saved: BrainForm, edit: BrainEdit): UpdateBrainContext | null {
  const form = editedForm(saved, edit);
  const trimmed = { title: form.title.trim(), projectId: form.projectId, content: form.content.trim() };
  const fields = BRAIN_FIELDS.filter((field) => trimmed[field] !== saved[field]);
  return fields.length > 0 ? (Object.fromEntries(fields.map((field) => [field, trimmed[field]])) as UpdateBrainContext) : null;
}

export function isValidForm({ title, content }: BrainForm): boolean {
  const [name, text] = [title.trim(), content.trim()];
  return name !== "" && name.length <= BRAIN_TITLE_LIMIT && text !== "" && text.length <= BRAIN_CONTENT_LIMIT;
}

export type BrainDetailView = "loading" | "error" | "deleted" | "writing" | "failed" | "content";

export function detailView(context: BrainContextDetail | null, error: unknown): BrainDetailView {
  if (isNotFound(error)) return "deleted";
  if (!context) return error ? "error" : "loading";
  if (hasText(context)) return "content";
  return context.state === "writing" ? "writing" : "failed";
}

export function rowStatus({ state, error }: BrainContext): RecordStatus | null {
  if (state === "writing") return { label: BRAIN_LABELS.writingBadge, tone: "info", glyph: true, live: true };
  if (state === "failed") return { label: BRAIN_LABELS.failed, tone: "danger", glyph: true };
  return error === null ? null : { label: BRAIN_LABELS.updateFailedBadge, tone: "warning", glyph: true };
}

export function rowSubtitle(context: BrainContext): string {
  if (context.state === "writing") return hasText(context) ? BRAIN_LABELS.updating : BRAIN_LABELS.writing;
  if (context.state === "failed") return context.error ?? BRAIN_LABELS.failed;
  return context.error === null ? context.summary : BRAIN_LABELS.updateFailed(context.error);
}
