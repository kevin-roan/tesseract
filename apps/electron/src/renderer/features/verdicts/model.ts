import {
  BUILD_PROFILES,
  type AgentRun,
  type BuildProfile,
  type BuildTarget,
  type CreateVerdict,
  type Project,
  type UpdateVerdict,
  type Verdict,
  type VerdictAction,
  type VerdictChat,
} from "@tesseract/protocol";
import { runTitle } from "../../components/Sidebar";
import { ALL_PROJECTS_KEY } from "../agents/constants";
import { DEFAULT_MODE, matchesProjectFilter, projectFilterOptions, projectName, type ForkLookup, type ProjectNames } from "../agents/model";
import { savedChoice, startChoice } from "../agents/providers";
import { profileLabel, targetLabel } from "../projects/model";
import {
  ACTIVE_VERDICT_STATES,
  DEFAULT_BUILD_PROFILE,
  DEFAULT_NOTIFY,
  FALLBACK_PACKAGE_MANAGER,
  FINISHED_CHAT_STATUSES,
} from "./constants";
import { CHAT_PICKER_LABELS, VERDICT_ACTION_LABELS, VERDICT_FORM_LABELS, VERDICTS_LABELS } from "./labels";
import type { ActionDraft, ActionPreset, ChatChoice, ChatPickerFilters, ChatPickerStatus, ChatSelection, FormErrors, VerdictForm, VerdictProgress } from "./types";

export const EMPTY_SELECTION: ChatSelection = { ids: [], anchor: null };

export function toggleSelected(selection: ChatSelection, id: string): ChatSelection {
  const ids = selection.ids.includes(id) ? selection.ids.filter((entry) => entry !== id) : [...selection.ids, id];
  return { ids, anchor: id };
}

/** Adds every chat between the anchor and `id` in `ordered` (one project's list); toggles `id` alone when the anchor is elsewhere. */
export function selectRange(selection: ChatSelection, id: string, ordered: readonly string[]): ChatSelection {
  const from = selection.anchor === null ? -1 : ordered.indexOf(selection.anchor);
  const to = ordered.indexOf(id);
  if (from < 0 || to < 0) return selection.ids.includes(id) ? { ...selection, anchor: id } : { ids: [...selection.ids, id], anchor: id };
  const range = ordered.slice(Math.min(from, to), Math.max(from, to) + 1);
  return { ids: [...selection.ids, ...range.filter((entry) => !selection.ids.includes(entry))], anchor: selection.anchor };
}

export function selectOnly(ids: readonly string[]): ChatSelection {
  return { ids: [...new Set(ids)], anchor: ids.at(-1) ?? null };
}

export function chatChoices(runs: readonly AgentRun[], forkOf: ForkLookup, fallbackTitle: string = VERDICT_FORM_LABELS.untitledChat): ChatChoice[] {
  const activity = (run: AgentRun) => Date.parse(run.endedAt ?? run.startedAt) || 0;
  return runs
    .filter((run) => !run.archivedAt)
    .sort((a, b) => Number(b.state === "running") - Number(a.state === "running") || activity(b) - activity(a))
    .map((run) => ({
      id: run.id,
      title: runTitle(run.title || run.prompt, fallbackTitle),
      fork: forkOf(run),
      projectId: run.projectId,
      running: run.state === "running",
      errored: run.state === "failed",
      activeAt: run.endedAt ?? run.startedAt,
    }));
}

export function verdictChatChoices(chats: readonly VerdictChat[]): ChatChoice[] {
  return chats.map((chat) => ({
    id: chat.agentRunId,
    title: chat.title,
    projectId: chat.projectId,
    running: chat.status === "running",
    errored: chat.status === "failed",
    activeAt: chat.updatedAt,
  }));
}

/** The chats already chosen come first, so opening a long list shows them. */
export function pinnedFirst(choices: readonly ChatChoice[], pinned: readonly string[]): ChatChoice[] {
  return [...choices.filter((chat) => pinned.includes(chat.id)), ...choices.filter((chat) => !pinned.includes(chat.id))];
}

function matchesPickerStatus(chat: ChatChoice, status: ChatPickerStatus): boolean {
  if (status === "all") return true;
  if (status === "running") return chat.running;
  if (status === "errored") return chat.errored;
  return !chat.running && !chat.errored;
}

/** The chats matching the filters, and how many each status would show under the same project and search. */
export function filterChatChoices(
  choices: readonly ChatChoice[],
  { status, project, query }: ChatPickerFilters,
  names: ProjectNames,
): { chats: ChatChoice[]; counts: Record<ChatPickerStatus, number> } {
  const needle = query.trim().toLowerCase();
  const pool = choices.filter(
    (chat) =>
      matchesProjectFilter(chat.projectId, project) &&
      (!needle || chat.title.toLowerCase().includes(needle) || projectName(chat.projectId, names).toLowerCase().includes(needle)),
  );
  const running = pool.filter((chat) => chat.running).length;
  const errored = pool.filter((chat) => chat.errored).length;
  return {
    chats: pool.filter((chat) => matchesPickerStatus(chat, status)),
    counts: { all: pool.length, running, completed: pool.length - running - errored, errored },
  };
}

export function chatProjectChoices(choices: readonly ChatChoice[], selected: string, names: ProjectNames): Choice[] {
  return [{ id: ALL_PROJECTS_KEY, label: CHAT_PICKER_LABELS.allProjects }, ...projectFilterOptions(choices, selected, names)];
}

export function runningChatIds(runs: readonly Pick<AgentRun, "id" | "projectId" | "state" | "archivedAt">[], projectId: string): string[] {
  return runs.filter((run) => run.projectId === projectId && run.state === "running" && !run.archivedAt).map((run) => run.id);
}

/** The project every chat belongs to; null when they span several or one has none. */
export function sharedProjectId(chats: readonly Pick<ChatChoice, "projectId">[]): string | null {
  const ids = new Set(chats.map((chat) => chat.projectId));
  if (ids.size !== 1) return null;
  return [...ids][0] ?? null;
}

export function defaultVerdictName(chats: readonly Pick<ChatChoice, "projectId">[], names: Readonly<Record<string, string>>): string {
  const shared = sharedProjectId(chats);
  return VERDICT_FORM_LABELS.defaultName(chats.length, shared ? (names[shared] ?? shared) : null);
}

export function emptyVerdictForm(runIds: readonly string[], name: string): VerdictForm {
  return { name, runIds: [...runIds], notify: { ...DEFAULT_NOTIFY }, requireSuccess: true, actions: [] };
}

export function createDraft(preset: ActionPreset, key: string, project: Pick<Project, "buildTargets"> | null = null): ActionDraft {
  switch (preset) {
    case "commit":
    case "push":
    case "pull":
      return { key, kind: "git", action: preset, message: "" };
    case "build":
      return { key, kind: "build", target: project?.buildTargets[0] ?? null, profile: DEFAULT_BUILD_PROFILE };
    case "command":
      return { key, kind: "command", command: "" };
    case "prompt":
      return { key, kind: "prompt", prompt: "", mode: DEFAULT_MODE, choice: null };
  }
}

export function draftFromAction(action: VerdictAction, key: string): ActionDraft {
  switch (action.kind) {
    case "git":
      return { key, kind: "git", action: action.action, message: action.message ?? "" };
    case "build":
      return { key, kind: "build", target: action.target, profile: action.profile ?? DEFAULT_BUILD_PROFILE };
    case "command":
      return { key, kind: "command", command: action.command };
    case "prompt":
      return { key, kind: "prompt", prompt: action.prompt, mode: action.mode ?? DEFAULT_MODE, choice: savedChoice(action) };
  }
}

type DraftResult = { action: VerdictAction; error?: undefined } | { action?: undefined; error: string };

export function draftToAction(draft: ActionDraft, projectId?: string): DraftResult {
  const scope = projectId === undefined ? {} : { projectId };
  switch (draft.kind) {
    case "git": {
      const message = draft.action === "commit" ? draft.message.trim() : "";
      return { action: { kind: "git", action: draft.action, ...scope, ...(message ? { message } : {}) } };
    }
    case "build":
      if (!draft.target) return { error: VERDICT_FORM_LABELS.errors.target };
      return { action: { kind: "build", target: draft.target, profile: draft.profile, ...scope } };
    case "command": {
      const command = draft.command.trim();
      if (!command) return { error: VERDICT_FORM_LABELS.errors.command };
      return { action: { kind: "command", command, ...scope } };
    }
    case "prompt": {
      const prompt = draft.prompt.trim();
      if (!prompt) return { error: VERDICT_FORM_LABELS.errors.prompt };
      return { action: { kind: "prompt", prompt, mode: draft.mode, ...(draft.choice ? startChoice(draft.choice) : {}), ...scope } };
    }
  }
}

export interface FormScope {
  /** Project the actions run in; null: none chosen. */
  actionProjectId: string | null;
  /** Project all chats share; actions in it need no explicit `projectId`. */
  sharedProjectId: string | null;
}

export interface FormResult<T> {
  body: T | null;
  errors: FormErrors;
}

function formParts(form: VerdictForm, scope: FormScope) {
  const errors: Record<string, string> = {};
  if (form.runIds.length === 0) errors.runIds = VERDICT_FORM_LABELS.noChats;
  if (form.actions.length > 0 && scope.actionProjectId === null) errors.project = VERDICT_FORM_LABELS.errors.project;
  const explicit = scope.actionProjectId !== null && scope.actionProjectId !== scope.sharedProjectId ? scope.actionProjectId : undefined;
  const actions: VerdictAction[] = [];
  for (const draft of form.actions) {
    const result = draftToAction(draft, explicit);
    if (result.error !== undefined) errors[draft.key] = result.error;
    else actions.push(result.action);
  }
  return { errors, actions, name: form.name.trim() };
}

export function formToCreate(form: VerdictForm, scope: FormScope): FormResult<CreateVerdict> {
  const { errors, actions, name } = formParts(form, scope);
  if (Object.keys(errors).length > 0) return { body: null, errors };
  return {
    body: {
      ...(name ? { name } : {}),
      agentRunIds: [...form.runIds],
      notify: { ...form.notify },
      actions,
      requireSuccess: form.requireSuccess,
    },
    errors,
  };
}

export function formToUpdate(form: VerdictForm, scope: FormScope): FormResult<UpdateVerdict> {
  const { errors, actions, name } = formParts(form, scope);
  if (!name) errors.name = VERDICT_FORM_LABELS.errors.name;
  if (Object.keys(errors).length > 0) return { body: null, errors };
  return {
    body: { name, agentRunIds: [...form.runIds], notify: { ...form.notify }, actions, requireSuccess: form.requireSuccess },
    errors,
  };
}

export function verdictToForm(verdict: Verdict, key: (index: number) => string): VerdictForm {
  return {
    name: verdict.name,
    runIds: verdict.chats.map((chat) => chat.agentRunId),
    notify: { ...verdict.notify },
    requireSuccess: verdict.requireSuccess,
    actions: verdict.actions.map((action, index) => draftFromAction(action, key(index))),
  };
}

export function verdictActionProjectId(verdict: Verdict): string | null {
  return verdict.actions.find((action) => action.projectId)?.projectId ?? sharedProjectId(verdict.chats);
}

export function moveItem<T>(items: readonly T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return [...items];
  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved!);
  return next;
}

export function patchDraft(drafts: readonly ActionDraft[], key: string, patch: Partial<ActionDraft>): ActionDraft[] {
  return drafts.map((draft) => (draft.key === key ? ({ ...draft, ...patch } as ActionDraft) : draft));
}

export function commandSuggestions(project: Pick<Project, "scripts" | "packageManager"> | null): string[] {
  if (!project) return [];
  const manager = project.packageManager ?? FALLBACK_PACKAGE_MANAGER;
  return project.scripts.map((script) => `${manager} run ${script}`);
}

export function verdictProgress(chats: readonly Pick<VerdictChat, "status">[]): VerdictProgress {
  const count = (status: VerdictChat["status"]) => chats.filter((chat) => chat.status === status).length;
  return {
    total: chats.length,
    finished: chats.filter((chat) => FINISHED_CHAT_STATUSES.includes(chat.status)).length,
    running: count("running"),
    attention: count("attention"),
    succeeded: count("succeeded"),
    failed: count("failed"),
    cancelled: count("cancelled"),
  };
}

export function progressRatio(progress: VerdictProgress): number {
  return progress.total === 0 ? 0 : progress.finished / progress.total;
}

/** The chat a collapsed verdict names: one that needs you, else a failed one, else the first. */
export function leadChat(chats: readonly VerdictChat[]): VerdictChat | null {
  return chats.find((chat) => chat.status === "attention") ?? chats.find((chat) => chat.status === "failed") ?? chats[0] ?? null;
}

export function isActiveVerdict(verdict: Pick<Verdict, "state">): boolean {
  return ACTIVE_VERDICT_STATES.includes(verdict.state);
}

export function activeVerdictCount(verdicts: readonly Pick<Verdict, "state">[] | null | undefined): number {
  return (verdicts ?? []).filter(isActiveVerdict).length;
}

export function sortVerdicts(verdicts: readonly Verdict[]): Verdict[] {
  return [...verdicts].sort(
    (a, b) => Number(isActiveVerdict(b)) - Number(isActiveVerdict(a)) || Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
  );
}

export function groupVerdicts(verdicts: readonly Verdict[]): { active: Verdict[]; finished: Verdict[] } {
  const sorted = sortVerdicts(verdicts);
  return { active: sorted.filter(isActiveVerdict), finished: sorted.filter((verdict) => !isActiveVerdict(verdict)) };
}

export function upsertVerdict(verdicts: readonly Verdict[] | undefined, verdict: Verdict): Verdict[] {
  const list = verdicts ?? [];
  return list.some((entry) => entry.id === verdict.id) ? list.map((entry) => (entry.id === verdict.id ? verdict : entry)) : [verdict, ...list];
}

export function removeVerdict(verdicts: readonly Verdict[] | undefined, id: string): Verdict[] {
  return (verdicts ?? []).filter((entry) => entry.id !== id);
}

/** `agent` is the name of what answers a prompt, when known. */
export function actionSummary(action: VerdictAction, agent: string | null = null): string {
  switch (action.kind) {
    case "git":
      return VERDICT_ACTION_LABELS.summary(VERDICT_ACTION_LABELS.git[action.action], action.message ?? null);
    case "build":
      return VERDICT_ACTION_LABELS.summary(VERDICT_ACTION_LABELS.build, `${targetLabel(action.target)} (${profileLabel(action.profile ?? DEFAULT_BUILD_PROFILE)})`);
    case "command":
      return VERDICT_ACTION_LABELS.summary(VERDICT_ACTION_LABELS.command, action.command);
    case "prompt":
      return VERDICT_ACTION_LABELS.summary(VERDICT_ACTION_LABELS.prompt(agent), runTitle(action.prompt, action.prompt));
  }
}

export function actionPreset(action: Pick<VerdictAction, "kind"> & { action?: string }): ActionPreset {
  if (action.kind === "git") return (action.action as ActionPreset | undefined) ?? "commit";
  return action.kind;
}

export function canRunNow(verdict: Pick<Verdict, "state" | "actions">): boolean {
  return verdict.actions.length > 0 && verdict.state !== "acting";
}

export type RunIntent = "now" | "again" | "retry" | "anyway";

/** What running the actions means for this verdict: the controller goes on from the first one that did not succeed. */
export function runIntent({ state, actionResults }: Pick<Verdict, "state" | "actionResults">): RunIntent {
  if (state === "watching") return "now";
  if (actionResults.every((result) => result.state === "succeeded")) return "again";
  return actionResults.some((result) => result.state === "failed") ? "retry" : "anyway";
}

/** How many chats a retry starts again; none while the verdict is active. */
export function retryableChats(verdict: Pick<Verdict, "state" | "chats">): number {
  return isActiveVerdict(verdict) ? 0 : verdict.chats.filter((chat) => chat.status === "failed" || chat.status === "cancelled").length;
}

/** Why a failed verdict failed; null for any other. */
export function failureReason(verdict: Pick<Verdict, "state" | "chats" | "actionResults">): string | null {
  if (verdict.state !== "failed") return null;
  const action = verdict.actionResults.findIndex((result) => result.state === "failed");
  if (action >= 0) return VERDICTS_LABELS.failure.action(action + 1);
  const chats = retryableChats(verdict);
  return chats > 0 ? VERDICTS_LABELS.failure.chats(chats, verdict.actionResults.length > 0) : null;
}

export function canEdit(verdict: Pick<Verdict, "state">): boolean {
  return verdict.state === "watching";
}

export function canCancel(verdict: Pick<Verdict, "state">): boolean {
  return isActiveVerdict(verdict);
}

export interface Choice<T extends string = string> {
  id: T;
  label: string;
  disabled?: boolean;
}

export const PROFILE_CHOICES: readonly Choice<BuildProfile>[] = BUILD_PROFILES.map((profile) => ({ id: profile, label: profileLabel(profile) }));

export function buildTargetChoices(project: Pick<Project, "buildTargets"> | null): Choice<BuildTarget>[] {
  return (project?.buildTargets ?? []).map((target) => ({ id: target, label: targetLabel(target) }));
}

/** Projects to run the actions in, led by a disabled prompt while none is chosen. */
export function projectChoices(projects: readonly Pick<Project, "id" | "name">[], selected: string | null): Choice[] {
  const choices = projects.map((project) => ({ id: project.id, label: project.name }));
  return selected === null ? [{ id: "", label: VERDICT_FORM_LABELS.noProject, disabled: true }, ...choices] : choices;
}
