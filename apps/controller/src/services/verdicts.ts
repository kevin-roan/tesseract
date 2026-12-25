import {
  agentRunChoice,
  createId,
  FINAL_VERDICT_STATES,
  isFinalBuildState,
  isFinalProcessState,
  LIMITS,
  VerdictNotifySchema,
  type AgentRun,
  type CreateVerdict,
  type InboxKind,
  type ServerEvent,
  type UpdateVerdict,
  type Verdict,
  type VerdictAction,
  type VerdictActionResult,
  type VerdictChat,
  type VerdictChatStatus,
  type VerdictQuery,
  type VerdictState,
} from "@tesseract/protocol";
import { badRequest, conflict, errorMessage, notFound } from "../core/errors";
import { nowIso } from "../core/time";
import type { EventHub } from "../core/events";
import type { Logger } from "../core/logger";
import type { Repositories } from "../db/repositories";
import type { AgentRunService } from "./agent-runs";
import type { BuildService } from "./builds";
import { snippet, type InboxService } from "./inbox";
import type { ProcessService } from "./processes";
import type { ProjectService } from "./projects";

export const VERDICT_RESTART_DETAIL = "The controller restarted before this finished";
const CANCELLED_DETAIL = "Cancelled";
const ATTENTION_KINDS = ["needs_input", "permission"] as const satisfies readonly InboxKind[];
const FINAL_CHAT_STATUSES: readonly VerdictChatStatus[] = ["succeeded", "failed", "cancelled"];
const TITLE_CHARS = 120;
const OUTPUT_LINES = 40;

export type VerdictDeps = {
  inbox: Pick<InboxService, "add">;
  agentRuns: Pick<AgentRunService, "start" | "cancel" | "retry" | "onResumed">;
  projects: Pick<ProjectService, "require" | "runGit">;
  builds: Pick<BuildService, "start" | "cancel" | "get">;
  processes: Pick<ProcessService, "start" | "stop" | "get" | "logTail">;
};

type Outcome = { ok: boolean; detail: string | null };
type Started = (refId: string, stop: () => Promise<unknown>) => void;

const isFinalChat = (status: VerdictChatStatus) => FINAL_CHAT_STATUSES.includes(status);
const isFinalVerdict = (state: VerdictState) => (FINAL_VERDICT_STATES as readonly VerdictState[]).includes(state);
const isUnsuccessful = (chat: VerdictChat) => chat.status === "failed" || chat.status === "cancelled";
const isTruthy = (flag: VerdictQuery["active"]) => flag === "1" || flag === "true";
const pending = (): VerdictActionResult => ({ state: "pending", detail: null, refId: null, startedAt: null, endedAt: null });
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function tail(text: string, max = LIMITS.maxVerdictActionDetailLength): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  return trimmed.length > max ? `…${trimmed.slice(-(max - 1))}` : trimmed;
}

/** The project every chat is in; null when they span projects or have none. */
export function sharedProject(chats: readonly Pick<VerdictChat, "projectId">[]): string | null {
  const ids = new Set(chats.map((chat) => chat.projectId));
  return ids.size === 1 ? ([...ids][0] ?? null) : null;
}

export function commitMessage(verdict: Pick<Verdict, "name" | "chats">): string {
  const titles = verdict.chats.map((chat) => chat.title).filter(Boolean);
  if (titles.length === 1) return titles[0]!;
  return [verdict.name, "", ...titles.map((title) => `- ${title}`)].join("\n");
}

const sameChat = (a: VerdictChat, b: VerdictChat) =>
  a.agentRunId === b.agentRunId && a.sessionId === b.sessionId && a.projectId === b.projectId && a.title === b.title && a.status === b.status && a.detail === b.detail;

/**
 * Watches a set of chats (docs/architecture/controller.md, "Verdicts"): keeps each chat's status in
 * step with its latest run and the inbox, notifies through the inbox, and once every chat finished
 * runs the verdict's actions one after the other.
 */
export class VerdictService {
  /** Verdict id → stops the action it is running. */
  private readonly stops = new Map<string, () => Promise<unknown>>();
  /** Verdict id → its current pass over the actions; one that was cancelled and run again leaves the old pass behind. */
  private readonly passes = new Map<string, symbol>();

  constructor(
    private readonly repos: Repositories,
    private readonly hub: EventHub,
    private readonly deps: VerdictDeps,
    private readonly logger: Logger,
  ) {}

  list(query: VerdictQuery = {}): Verdict[] {
    const where = isTruthy(query.active) ? "state IN ('watching', 'acting')" : undefined;
    return this.repos.verdicts.list({ limit: LIMITS.maxVerdictList, where });
  }

  get(id: string): Verdict {
    return this.require(id);
  }

  create(input: CreateVerdict): Verdict {
    const chats = this.resolveChats(input.agentRunIds, []);
    const actions = input.actions ?? [];
    this.checkActions(actions, chats);
    const now = nowIso();
    const shared = sharedProject(chats);
    const verdict = this.save({
      id: createId("verdict"),
      name: input.name ?? (shared ? (this.repos.projectName(shared) ?? shared) : plural(chats.length, "chat")),
      chats,
      notify: VerdictNotifySchema.parse(input.notify ?? {}),
      actions,
      actionResults: actions.map(pending),
      requireSuccess: input.requireSuccess ?? true,
      state: "watching",
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    });
    this.logger.info("verdict created", { id: verdict.id, chats: chats.length, actions: actions.length });
    return this.settleIfFinished(verdict);
  }

  /** Only while `watching`; new chats or actions start over with pending results. */
  update(id: string, input: UpdateVerdict): Verdict {
    const verdict = this.require(id);
    if (verdict.state !== "watching") throw conflict(`Verdict ${id} is ${verdict.state}; only a watching verdict can change`);
    const chats = input.agentRunIds ? this.resolveChats(input.agentRunIds, verdict.chats) : verdict.chats;
    const actions = input.actions ?? verdict.actions;
    this.checkActions(actions, chats);
    const next = this.save({
      ...verdict,
      name: input.name ?? verdict.name,
      chats,
      notify: { ...verdict.notify, ...input.notify },
      actions,
      actionResults: input.actions ? actions.map(pending) : verdict.actionResults,
      requireSuccess: input.requireSuccess ?? verdict.requireSuccess,
      updatedAt: nowIso(),
    });
    return this.settleIfFinished(next);
  }

  /** Stops the running action (its result fails, the pending ones are skipped); 409 once final. */
  cancel(id: string): Verdict {
    const verdict = this.require(id);
    if (isFinalVerdict(verdict.state)) throw conflict(`Verdict ${id} is already ${verdict.state}`);
    this.stopAction(id);
    this.logger.info("verdict cancelled", { id });
    return this.finish(verdict, "cancelled", CANCELLED_DETAIL);
  }

  /**
   * Runs the actions now, whatever the chats' outcome. A final verdict goes on from the first action that did not
   * succeed, or runs them all again when every one did; 409 while `acting` or without actions to run again.
   */
  run(id: string): Verdict {
    const verdict = this.require(id);
    if (verdict.state === "acting") throw conflict(`Verdict ${id} is already running its actions`);
    if (verdict.state === "watching") return this.begin(verdict);
    if (verdict.actions.length === 0) throw conflict(`Verdict ${id} has no actions to run`);
    const from = verdict.actionResults.findIndex((result) => result.state !== "succeeded");
    const actionResults = verdict.actionResults.map((result, index) => (index < from ? result : pending()));
    return this.begin({ ...verdict, actionResults, completedAt: null });
  }

  /**
   * Starts the failed and cancelled chats of a final verdict again and watches them; the actions start over once all
   * finished. Chats that went on since count as they are now. 409 when not final, or when no chat needs a retry.
   */
  retry(id: string): Verdict {
    const verdict = this.require(id);
    if (!isFinalVerdict(verdict.state)) throw conflict(`Verdict ${id} is ${verdict.state}; only a finished verdict can retry its chats`);
    if (!verdict.chats.some(isUnsuccessful)) throw conflict(`Verdict ${id} has no failed chats to retry`);
    const failures: { chat: VerdictChat; error: unknown }[] = [];
    const chats = verdict.chats.map((before) => {
      const run = this.repos.agentRuns.get(before.agentRunId);
      if (!run) {
        if (isUnsuccessful(before)) failures.push({ chat: before, error: notFound(`Agent run ${before.agentRunId} not found`) });
        return before;
      }
      const latest = this.latestRun(run);
      const chat = this.observe(before, latest);
      if (!isUnsuccessful(chat)) return chat;
      try {
        return this.observe(chat, this.deps.agentRuns.retry(latest.id));
      } catch (error) {
        failures.push({ chat, error });
        return chat;
      }
    });
    const [failure] = failures;
    if (failure && chats.every((chat) => isFinalChat(chat.status))) throw failure.error;
    const next = this.save({ ...verdict, chats, actionResults: verdict.actions.map(pending), state: "watching", updatedAt: nowIso(), completedAt: null });
    this.logger.info("verdict retried", { id, failures: failures.length });
    for (const { chat, error } of failures) {
      this.notify(next, "a chat could not be retried", `${chat.title}: ${errorMessage(error)}`, chat.projectId);
    }
    return this.settleIfFinished(next);
  }

  delete(id: string): Verdict {
    const verdict = this.require(id);
    this.stopAction(id);
    this.passes.delete(id);
    this.repos.deleteVerdict(id);
    this.hub.publish({ type: "verdict.deleted", id });
    return verdict;
  }

  /** Follows runs and the inbox to keep watched chats current. Returns the unsubscribe function. */
  follow(): () => void {
    const unfollow = this.deps.agentRuns.onResumed((previousId, run) => this.runResumed(previousId, run));
    const unsubscribe = this.hub.subscribe((event) => {
      if (event.type === "agent.updated") this.runUpdated(event.run);
      else if (event.type === "inbox.updated" && event.item?.kind !== "verdict") this.refreshWatching(() => true);
    });
    return () => {
      unfollow();
      unsubscribe();
    };
  }

  /** After a restart: verdicts stopped mid-action fail, watching ones catch up with their runs. */
  reconcile(): void {
    for (const verdict of this.repos.verdicts.where("state = 'acting'")) {
      this.actionsEnded(this.finish(verdict, "failed", VERDICT_RESTART_DETAIL));
    }
    this.refreshWatching(() => true);
  }

  /** A chat without a session cannot be followed to the run that takes over from it, so it is pointed there. */
  private runResumed(previousId: string, run: AgentRun): void {
    for (const verdict of this.repos.verdicts.where("state = 'watching'")) {
      if (!verdict.chats.some((chat) => chat.agentRunId === previousId)) continue;
      const chats = verdict.chats.map((chat) => (chat.agentRunId === previousId ? this.observe(chat, run) : chat));
      this.save({ ...verdict, chats, updatedAt: nowIso() });
    }
  }

  private runUpdated(run: AgentRun): void {
    const sessions = [run.sessionId, run.resumedSessionId].filter((id) => id !== null);
    this.refreshWatching((chat) => chat.agentRunId === run.id || (chat.sessionId !== null && sessions.includes(chat.sessionId)));
  }

  private refreshWatching(concerns: (chat: VerdictChat) => boolean): void {
    for (const verdict of this.repos.verdicts.where("state = 'watching'")) {
      if (verdict.chats.some(concerns)) this.refresh(verdict);
    }
  }

  private refresh(verdict: Verdict): void {
    const chats = verdict.chats.map((chat) => {
      const run = this.repos.agentRuns.get(chat.agentRunId);
      return run ? this.observe(chat, this.latestRun(run)) : chat;
    });
    if (chats.every((chat, index) => chat === verdict.chats[index])) return;
    const next = this.save({ ...verdict, chats, updatedAt: nowIso() });
    chats.forEach((chat, index) => {
      const before = verdict.chats[index];
      if (before && before.status !== chat.status) this.chatChanged(next, chat);
    });
    this.settleIfFinished(next);
  }

  private chatChanged(verdict: Verdict, chat: VerdictChat): void {
    const { notify } = verdict;
    const body = chat.detail ? `${chat.title}: ${snippet(chat.detail)}` : chat.title;
    if (chat.status === "attention" && notify.attention) this.notify(verdict, "needs attention", body, chat.projectId);
    else if (chat.status === "failed" && notify.failure) this.notify(verdict, "a chat failed", body, chat.projectId);
    else if (isFinalChat(chat.status) && notify.eachFinished) this.notify(verdict, `a chat ${chat.status}`, body, chat.projectId);
  }

  private settleIfFinished(verdict: Verdict): Verdict {
    if (verdict.state !== "watching" || !verdict.chats.every((chat) => isFinalChat(chat.status))) return verdict;
    const unsuccessful = verdict.chats.filter(isUnsuccessful).length;
    const summary = `${plural(verdict.chats.length, "chat")} finished${unsuccessful > 0 ? `, ${unsuccessful} without success` : ""}`;
    if (verdict.requireSuccess && unsuccessful > 0) {
      const failed = this.finish(verdict, "failed", null);
      if (verdict.notify.failure || verdict.notify.allFinished) {
        this.notify(failed, "failed", verdict.actions.length > 0 ? `${summary}; the actions were skipped` : summary, sharedProject(verdict.chats));
      }
      return failed;
    }
    if (verdict.notify.allFinished) {
      const next = verdict.actions.length > 0 ? `; running ${plural(verdict.actions.length, "action")}` : "";
      this.notify(verdict, "all chats finished", `${summary}${next}`, sharedProject(verdict.chats));
    }
    return this.begin(verdict);
  }

  private begin(verdict: Verdict): Verdict {
    if (verdict.actions.length === 0) return this.finish(verdict, "done", null);
    const acting = this.save({ ...verdict, state: "acting", updatedAt: nowIso() });
    this.logger.info("verdict acting", { id: verdict.id, actions: verdict.actions.length });
    const pass = Symbol(verdict.id);
    this.passes.set(verdict.id, pass);
    void Promise.resolve().then(() => this.runActions(verdict.id, pass));
    return acting;
  }

  private async runActions(id: string, pass: symbol): Promise<void> {
    const acting = () => {
      const verdict = this.passes.get(id) === pass ? this.repos.verdicts.get(id) : null;
      return verdict?.state === "acting" ? verdict : null;
    };
    for (let index = 0; ; index += 1) {
      const verdict = acting();
      if (!verdict) return;
      const action = verdict.actions[index];
      if (!action) {
        this.actionsEnded(this.finish(verdict, "done", null));
        return;
      }
      if (verdict.actionResults[index]?.state === "succeeded") continue;
      this.setResult(verdict, index, { state: "running", startedAt: nowIso() });
      let outcome: Outcome;
      try {
        outcome = await this.perform(verdict, action, (refId, stop) => {
          const current = acting();
          if (!current) {
            stop().catch((error: unknown) => this.logger.warn("could not stop a verdict action", { id, error }));
            return;
          }
          this.stops.set(id, stop);
          this.setResult(current, index, { refId });
        });
      } catch (error) {
        outcome = { ok: false, detail: errorMessage(error) };
      }
      const current = acting();
      if (!current) return;
      this.stops.delete(id);
      const ended = this.setResult(current, index, { state: outcome.ok ? "succeeded" : "failed", detail: tail(outcome.detail ?? ""), endedAt: nowIso() });
      if (!outcome.ok) {
        this.logger.info("verdict action failed", { id, index, kind: action.kind });
        this.actionsEnded(this.finish(ended, "failed", null));
        return;
      }
    }
  }

  private actionsEnded(verdict: Verdict): void {
    const ok = verdict.state === "done";
    if (!(verdict.notify.allFinished || (!ok && verdict.notify.failure))) return;
    const failedAt = verdict.actionResults.findIndex((result) => result.state === "failed");
    const failure = verdict.actionResults[failedAt];
    const body = ok
      ? `${plural(verdict.actions.length, "action")} succeeded`
      : `Action ${failedAt + 1} (${verdict.actions[failedAt]?.kind ?? "action"}) failed${failure?.detail ? `: ${snippet(failure.detail)}` : ""}`;
    this.notify(verdict, ok ? "done" : "failed", body, sharedProject(verdict.chats));
  }

  private async perform(verdict: Verdict, action: VerdictAction, started: Started): Promise<Outcome> {
    const projectId = action.projectId ?? sharedProject(verdict.chats);
    if (action.kind === "prompt") {
      const run = this.deps.agentRuns.start({ ...(projectId ? { projectId } : {}), prompt: action.prompt, mode: action.mode, ...agentRunChoice(action) }, { unattended: true });
      started(run.id, () => this.deps.agentRuns.cancel(run.id));
      const ended = await this.until(
        () => this.repos.agentRuns.get(run.id),
        (event) => (event.type === "agent.updated" && event.run.id === run.id ? event.run : null),
        (current) => current.state !== "running",
      );
      return { ok: ended.state === "succeeded", detail: ended.state === "succeeded" ? ended.result : ended.error };
    }
    if (projectId === null) throw badRequest(`A ${action.kind} action needs a project`);
    if (action.kind === "git") {
      const message = action.action === "commit" ? action.message || commitMessage(verdict) : action.message;
      const result = await this.deps.projects.runGit(projectId, { action: action.action, message });
      return { ok: true, detail: result.output || `git ${action.action} done` };
    }
    if (action.kind === "build") {
      const build = await this.deps.builds.start({ projectId, target: action.target, profile: action.profile });
      started(build.id, () => this.deps.builds.cancel(build.id));
      const ended = await this.until(
        () => this.deps.builds.get(build.id),
        (event) => (event.type === "build.updated" && event.build.id === build.id ? event.build : null),
        (current) => isFinalBuildState(current.state),
      );
      const files = ended.artifacts.map((artifact) => artifact.fileName).join(", ");
      return { ok: ended.state === "succeeded", detail: ended.error ?? (files ? `Built ${files}` : `Build ${ended.state}`) };
    }
    const process = await this.deps.processes.start({ projectId, command: action.command });
    started(process.id, () => this.deps.processes.stop(process.id));
    const ended = await this.until(
      () => this.deps.processes.get(process.id),
      (event) => (event.type === "process.updated" && event.process.id === process.id ? event.process : null),
      (current) => isFinalProcessState(current.state),
    );
    const output = this.deps.processes.logTail(process.id, OUTPUT_LINES).map((line) => line.text).join("\n");
    return { ok: ended.state === "exited" && ended.exitCode === 0, detail: output || `Exited with code ${ended.exitCode ?? "unknown"}` };
  }

  /** Resolves once `done` holds for the current value or a later event's. */
  private until<T>(current: () => T | null, pick: (event: ServerEvent) => T | null, done: (value: T) => boolean): Promise<T> {
    return new Promise((resolve) => {
      const unsubscribe = this.hub.subscribe((event) => {
        const value = pick(event);
        if (value !== null && done(value)) {
          unsubscribe();
          resolve(value);
        }
      });
      const now = current();
      if (now !== null && done(now)) {
        unsubscribe();
        resolve(now);
      }
    });
  }

  private stopAction(id: string): void {
    const stop = this.stops.get(id);
    this.stops.delete(id);
    stop?.().catch((error: unknown) => this.logger.warn("could not stop a verdict action", { id, error }));
  }

  /** Final state: a running action fails with `runningDetail` (when given), pending ones are skipped. */
  private finish(verdict: Verdict, state: VerdictState, runningDetail: string | null): Verdict {
    const now = nowIso();
    this.passes.delete(verdict.id);
    const actionResults = verdict.actionResults.map((result): VerdictActionResult => {
      if (result.state === "pending") return { ...result, state: "skipped" };
      if (result.state === "running") return { ...result, state: "failed", detail: runningDetail ?? result.detail, endedAt: now };
      return result;
    });
    return this.save({ ...verdict, state, actionResults, updatedAt: now, completedAt: now });
  }

  private setResult(verdict: Verdict, index: number, patch: Partial<VerdictActionResult>): Verdict {
    const actionResults = verdict.actionResults.map((result, at) => (at === index ? { ...result, ...patch } : result));
    return this.save({ ...verdict, actionResults, updatedAt: nowIso() });
  }

  /** One chat per session (or per run without one), each following its latest run; unknown runs are 404. */
  private resolveChats(agentRunIds: readonly string[], previous: readonly VerdictChat[]): VerdictChat[] {
    const chats = new Map<string, VerdictChat>();
    for (const id of agentRunIds) {
      const run = this.repos.agentRuns.get(id);
      if (!run) throw notFound(`Agent run ${id} not found`);
      const latest = this.latestRun(run);
      if (chats.has(latest.id)) continue;
      const known = previous.find((chat) => chat.agentRunId === latest.id);
      const first = run.sessionId ? (this.repos.agentRunsOfSession(run.sessionId).at(-1) ?? run) : run;
      const blank: VerdictChat = {
        agentRunId: latest.id,
        sessionId: latest.sessionId,
        projectId: latest.projectId,
        title: snippet(first.prompt, TITLE_CHARS),
        status: "running",
        detail: null,
        updatedAt: nowIso(),
      };
      chats.set(latest.id, this.observe(known ?? blank, latest));
    }
    return [...chats.values()];
  }

  /** The newest run of the chat: follow-ups resume its session (also when Claude gave the follow-up a new session id). */
  private latestRun(run: AgentRun): AgentRun {
    let latest = run;
    const seen = new Set<string>();
    while (latest.sessionId !== null && !seen.has(latest.sessionId)) {
      seen.add(latest.sessionId);
      const newest = this.repos.agentRunsOfSession(latest.sessionId)[0];
      if (newest && newest.startedAt > latest.startedAt) latest = newest;
    }
    return latest;
  }

  /** `attention` while an unread `needs_input`/`permission` item is open for the running run, else the run's state. */
  private observe(chat: VerdictChat, run: AgentRun): VerdictChat {
    const sessionId = run.sessionId ?? chat.sessionId;
    const ask = run.state === "running" ? this.repos.unreadInboxFor(ATTENTION_KINDS, { sessionId, agentRunId: run.id })[0] : undefined;
    /** A chat that continues by itself once a usage limit resets has not ended. */
    const waiting = Boolean(run.autoResumeAt);
    const outcome = run.state === "succeeded" ? run.result : run.state === "running" ? null : run.error;
    const next: VerdictChat = {
      ...chat,
      agentRunId: run.id,
      sessionId,
      projectId: run.projectId ?? chat.projectId,
      title: (sessionId ? this.repos.chatTitle(sessionId) : null) ?? chat.title,
      status: ask ? "attention" : waiting ? "running" : run.state,
      detail: ask ? snippet(ask.body || ask.title) : !outcome ? null : run.state === "failed" ? tail(outcome) : snippet(outcome),
    };
    return sameChat(next, chat) ? chat : { ...next, updatedAt: nowIso() };
  }

  /** Every action has a project (its own or the one the chats share); a prompt may run without one when no chat has a project. */
  private checkActions(actions: readonly VerdictAction[], chats: readonly VerdictChat[]): void {
    const shared = sharedProject(chats);
    const projectless = chats.every((chat) => chat.projectId === null);
    actions.forEach((action, index) => {
      const projectId = action.projectId ?? shared;
      if (projectId !== null) {
        this.deps.projects.require(projectId);
        return;
      }
      if (action.kind === "prompt" && projectless) return;
      throw badRequest(`Action ${index + 1} (${action.kind}) needs a projectId: the chats ${projectless ? "have no project" : "span several projects"}`);
    });
  }

  private notify(verdict: Verdict, what: string, body: string, projectId: string | null): void {
    this.deps.inbox.add({ kind: "verdict", title: `${verdict.name}: ${what}`, body, projectId, verdictId: verdict.id });
  }

  private save(verdict: Verdict): Verdict {
    this.repos.verdicts.save(verdict);
    this.hub.publish({ type: "verdict.updated", verdict: { ...verdict } });
    return verdict;
  }

  private require(id: string): Verdict {
    const verdict = this.repos.verdicts.get(id);
    if (!verdict) throw notFound(`Verdict ${id.slice(0, 80)} not found`);
    return verdict;
  }
}
