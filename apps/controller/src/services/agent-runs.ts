import {
  AGENT_SESSION_ID_PATTERN,
  AgentQuestionSchema,
  createId,
  DEFAULT_STOP_SIGNAL,
  forkSupport,
  islandProgress,
  LIMITS,
  type AgentQuestion,
  type AgentRun,
  type AgentRunBatchResult,
  type AgentRunDetail,
  type AgentRunEvent,
  type AgentRunFork,
  type AgentRunSearch,
  type AgentShell,
  type AgentShellLog,
  type AnswerAgentQuestion,
  type ArchiveAgentRuns,
  type DeleteAgentRuns,
  type GitDiff,
  type MarkAgentRun,
  type StartAgentRun,
  type StopSignal,
  type Upload,
} from "@tesseract/protocol";
import { badRequest, conflict, errorMessage, notFound, unavailable } from "../core/errors";
import { childEnv } from "../core/exec";
import { LineSplitter } from "../core/line-splitter";
import { locateConfiguredProject } from "../core/paths";
import { describeLeftovers, reapGroup, terminateGroup } from "../core/process-group";
import { RingBuffer } from "../core/ring-buffer";
import { nowIso } from "../core/time";
import type { EventHub } from "../core/events";
import type { Logger } from "../core/logger";
import type { Repositories } from "../db/repositories";
import type { Config } from "../config";
import type { BrainService } from "./brain";
import { claudeAccountEnv, type ClaudeAccountResolver } from "./claude-accounts";
import { claudeHookArgs } from "./claude-hook-settings";
import { resumeLocation } from "./claude-sessions";
import { searchMessages } from "./message-search";
import { CONFIDENTIAL_CLAUDE_ENV, redactSecrets, type ConfidentialProjects } from "./confidential";
import { discoverShells, readShellLog } from "./agent-shells";
import { ASK_TOOL, toEvent, type AgentEventBody, type AgentStreamResult, type ToolRequest } from "./agent-stream";
import type { ProviderRuntime, ProviderService } from "./providers";
import type { StreamParser } from "./providers/types";
import { generateRunTitle, type RunTitleRequest } from "./run-titles";
import type { GitService } from "./git";
import { lastReplyId } from "./transcripts";
import type { UploadService } from "./uploads";

export type AgentEventListener = (event: AgentRunEvent) => void;

type TrackedShell = AgentShell & { logPath: string };

type ShellHost = {
  shells: Map<string, TrackedShell>;
  proc: Bun.Subprocess<"pipe", "pipe", "pipe">;
};

/** A finished run whose claude process stays alive only for background shells it started, e.g. a dev server. */
type LingeringRun = ShellHost & { runId: string; sessionId: string | null };

type PendingQuestion = { question: AgentQuestion; input: ToolRequest["input"] };

type LiveRun = ShellHost & {
  run: AgentRun;
  runtime: ProviderRuntime;
  events: AgentRunEvent[];
  listeners: Set<AgentEventListener>;
  stderr: RingBuffer<string>;
  result: AgentStreamResult | null;
  /** Background agents still at work: a result before they report back is not the run's answer. */
  backgroundAgents: number;
  cancelRequested: boolean;
  /** Asked and not yet answered, oldest first; the run shows the first one. */
  questions: PendingQuestion[];
  stdinTimer: ReturnType<typeof setTimeout> | null;
  finished: Promise<AgentRun>;
};

const MAX_NDJSON_LINE_CHARS = 32 * 1024 * 1024;
const STDERR_LINES = 20;
const READER_GRACE_MS = 1_000;
const MAX_TRACKED_SHELLS = 32;
/**
 * How long claude may stay up after reporting its result before the run is settled anyway.
 * `claude -p` waits for background shells (up to two hours) before exiting, which would hold the
 * chat as "running" and queue every follow-up behind a dev server.
 */
const RESULT_EXIT_GRACE_MS = 3_000;
/** How long stdin stays open after a result without turns, in case the prompt's own turn follows it. */
const REPLAY_GRACE_MS = 1_000;
const SKIPPED_MESSAGE = "The user skipped the question. Continue with your best judgement, or say what you still need to know.";

/**
 * Starts `argv` only once a line arrives on stdin: `launch` sends it with the prompt after the baseline snapshot.
 * Claude Code gives up on stdin after 3s and resumes a chat without the prompt, and a snapshot of a large project
 * can take longer. `exec` keeps the pid, process group and stdin pipe, and `read` takes nothing past the newline.
 */
export function gatedArgv(argv: readonly string[]): string[] {
  return ["/bin/sh", "-c", 'IFS= read -r _ || exit 1; exec "$@"', "sh", ...argv];
}

/** What a fork copies: `sessionId` up to and including the message `at`, or all of it. */
type ForkSource = { sessionId: string; runId: string | null; at?: string };

/** Internal start options, not part of the HTTP `StartAgentRun` body. */
export type AgentRunStartOptions = { env?: Record<string, string>; unattended?: boolean; fork?: ForkSource };

export class AgentRunService {
  private readonly live = new Map<string, LiveRun>();
  private readonly replyListeners = new Set<() => void>();
  private readonly lingering = new Map<string, LingeringRun>();

  constructor(
    private readonly config: Config,
    private readonly repos: Repositories,
    private readonly hub: EventHub,
    private readonly uploads: UploadService,
    private readonly projects: ConfidentialProjects,
    private readonly accounts: ClaudeAccountResolver,
    private readonly providers: Pick<ProviderService, "choose">,
    private readonly logger: Logger,
    private readonly stopGraceMs: number = LIMITS.processStopGraceMs,
    private readonly git: GitService | null = null,
    private readonly brain: Pick<BrainService, "attach"> | null = null,
  ) {}

  private snapshotRef(runId: string): string {
    return `refs/tesseract/runs/${runId}`;
  }

  /**
   * Records the project's files before a chat's first run starts, so "changes" can show what the chat did.
   * Follow-ups keep the chat's earlier baseline. Never rejects: no baseline only means no per-chat changes.
   */
  private async baseline(runId: string, cwd: string, resumed: boolean): Promise<void> {
    if (!this.git) return;
    try {
      if (resumed) {
        const earlier = this.repos.chatRunIds(runId).filter((id) => id !== runId);
        for (const id of earlier) if (await this.git.hasSnapshot(cwd, this.snapshotRef(id))) return;
      }
      await this.git.snapshot(cwd, this.snapshotRef(runId));
    } catch (error) {
      this.logger.debug("run baseline failed", { id: runId, error });
    }
  }

  /** What this chat changed in its project: the working tree against the files as the chat's first run found them. */
  async changes(id: string): Promise<GitDiff> {
    const run = this.live.get(id)?.run ?? this.repos.agentRuns.get(id);
    if (!run) throw notFound(`Agent run ${id} not found`);
    if (!run.projectId || !this.git) throw notFound("This chat has no project");
    const location = locateConfiguredProject(this.config, run.projectId);
    if (!location.exists) throw notFound(`Project ${location.id} not found`);
    for (const runId of this.repos.chatRunIds(id)) {
      const diff = await this.git.diffSince(location.path, this.snapshotRef(runId));
      if (diff) return this.projects.isConfidential(location.id) ? { ...diff, patch: redactSecrets(diff.patch) } : diff;
    }
    throw notFound("Changes were not tracked for this chat");
  }

  /** Starts a run as `POST /v1/agent/runs` asks for it, looking up first what a `fork` copies. */
  async request({ fork, ...input }: StartAgentRun): Promise<AgentRun> {
    return this.start(input, fork ? { fork: await this.forkSource(fork, input) } : {});
  }

  private async forkSource(fork: AgentRunFork, input: Omit<StartAgentRun, "fork">): Promise<ForkSource> {
    const run = "runId" in fork ? (this.live.get(fork.runId)?.run ?? this.repos.agentRuns.get(fork.runId)) : null;
    if ("runId" in fork && !run) throw notFound(`Agent run ${fork.runId} not found`);
    if (run?.state === "running") throw conflict("This turn is still running; fork the chat once it ends");
    const sessionId = "sessionId" in fork ? fork.sessionId : run?.sessionId;
    if (!sessionId) throw conflict("This run has no session to fork");

    const { runtime } = this.providers.choose({ ...input, resumeSessionId: sessionId });
    const support = forkSupport(runtime.driver.agent);
    if (!support) throw badRequest(`${runtime.name} chats cannot be forked`);
    const turns = this.repos.agentRunsOfSession(sessionId).filter((turn) => turn.sessionId === sessionId);
    const newest = !run || !turns.some((turn) => turn.id !== run.id && turn.startedAt > run.startedAt);
    if (support === "chat") {
      if (!newest) throw conflict(`${runtime.name} chats can only be forked from their newest reply`);
      if (turns.some((turn) => turn.state === "running")) throw conflict("This chat is still running; fork it once it ends");
      return { sessionId, runId: run?.id ?? null };
    }
    if (!run) return { sessionId, runId: null };
    const transcript = run.endedAt ? this.accounts.transcriptPath(sessionId) : null;
    const at = transcript && run.endedAt ? await lastReplyId(transcript, run.endedAt) : null;
    if (!at && !newest) throw conflict("This turn is no longer in the chat's transcript, so it cannot be forked from here");
    return { sessionId, runId: run.id, ...(at ? { at } : {}) };
  }

  start(input: Omit<StartAgentRun, "fork">, options: AgentRunStartOptions = {}): AgentRun {
    const { fork } = options;
    /** The session the agent loads: the chat it continues, or the one it copies. */
    const sourceSessionId = fork?.sessionId ?? input.resumeSessionId;
    const { runtime, model, effort } = this.providers.choose({ ...input, resumeSessionId: sourceSessionId });
    const { driver, binary } = runtime;
    const isClaude = driver.agent === "claude";
    const { resumeSessionId } = input;
    if (resumeSessionId !== undefined && !AGENT_SESSION_ID_PATTERN.test(resumeSessionId)) {
      throw badRequest("resumeSessionId must be a session id (letters, digits, '.', '_' or '-')");
    }
    let cwd = this.config.workspace;
    let projectId: string | null = null;
    if (input.projectId !== undefined) {
      const location = locateConfiguredProject(this.config, input.projectId);
      if (!location.exists) throw notFound(`Project ${location.id} not found`);
      cwd = location.path;
      projectId = location.id;
    }
    if (isClaude && sourceSessionId !== undefined) ({ cwd, projectId } = resumeLocation(this.config, sourceSessionId, cwd, projectId));
    const confidential = projectId !== null && this.projects.isConfidential(projectId) ? projectId : null;
    if (confidential !== null && !isClaude) throw badRequest("Confidential projects run with Claude Code only");
    const attachments = this.uploads.resolve(input.attachmentIds ?? []);
    const brain = input.brainContextIds?.length ? this.brain?.attach(input.brainContextIds, projectId) : undefined;
    if (!binary) throw unavailable(`${runtime.name} (${runtime.command}) is not installed ${this.config.runtime === "host" ? "on this computer" : "in this sandbox"}`);
    const account = isClaude ? this.accounts.resolve(projectId, sourceSessionId) : null;
    const mode = input.mode ?? (isClaude ? null : "bypassPermissions");

    const lastTurn = resumeSessionId !== undefined ? this.repos.chatRun(resumeSessionId) : null;
    const run: AgentRun = {
      id: createId("agentRun"),
      projectId,
      prompt: input.prompt,
      title: resumeSessionId !== undefined ? this.repos.chatTitle(resumeSessionId) : null,
      agent: driver.agent,
      providerId: runtime.id,
      mode,
      model: model ?? null,
      effort: effort ?? null,
      attachments,
      brainContexts: brain?.contexts ?? [],
      sessionId: resumeSessionId ?? null,
      resumedSessionId: resumeSessionId ?? null,
      forkedFromSessionId: fork?.sessionId ?? null,
      forkedFromRunId: fork?.runId ?? null,
      claudeAccountId: account?.id ?? null,
      state: "running",
      startedAt: nowIso(),
      endedAt: null,
      usage: null,
      result: null,
      error: null,
      pendingQuestion: null,
      needsMe: input.needsMe ?? lastTurn?.needsMe ?? false,
      archivedAt: null,
    };
    const prior = resumeSessionId === undefined ? null : this.repos.chatUsage(resumeSessionId);
    const { argv, stdin } = driver.command({
      prompt: brain && !isClaude ? `${brain.text}\n\n${input.prompt}` : input.prompt,
      mode: mode ?? "bypassPermissions",
      model,
      effort,
      resumeSessionId: sourceSessionId,
      forkSession: fork !== undefined,
      forkAt: fork?.at,
      attachments,
      uploadsDir: this.uploads.root,
      launchArgs: runtime.launchArgs,
      ownEnv: runtime.ownEnv,
      ...(isClaude
        ? {
            claude: {
              context: brain?.text,
              permissionMode: input.mode ?? this.config.claudePermissionMode,
              hookArgs: claudeHookArgs(this.config, undefined, confidential),
              confidential: confidential ?? undefined,
              unattended: options.unattended,
            },
          }
        : {}),
    });
    const { CLAUDECODE: _nested, ...inherited } = childEnv();
    const env = runtime.env(account ? claudeAccountEnv(account, inherited) : inherited);
    const ready = this.baseline(run.id, cwd, resumeSessionId !== undefined);
    let proc: LiveRun["proc"];
    try {
      proc = Bun.spawn(gatedArgv([binary, ...argv]), {
        cwd,
        env: { ...env, ...options.env, ...(isClaude ? {} : { PWD: cwd }), ...(confidential ? CONFIDENTIAL_CLAUDE_ENV : {}), TESSERACT_AGENT_RUN_ID: run.id },
        stdin: "pipe",
        stdout: "pipe",
        stderr: "pipe",
        detached: true,
      });
    } catch (error) {
      throw unavailable(`Could not start ${runtime.name}: ${errorMessage(error)}`);
    }
    this.launch(run, proc, stdin, runtime, driver.parser(prior), ready);
    if (lastTurn) this.setNeedsMe(lastTurn.id, false);
    if (input.autoTitle) {
      const context = lastTurn ? { title: run.title, prompt: lastTurn.prompt, reply: lastTurn.result } : undefined;
      void this.writeTitle(run.id, { runtime, binary, prompt: input.prompt, context, model, env, uploadsDir: this.uploads.root, confidential: confidential !== null });
    }
    return { ...run };
  }

  /**
   * `ready` holds the agent back until the baseline snapshot is taken, so it cannot change files before it.
   * `proc` runs `gatedArgv`: the leading newline starts the agent, the rest is its prompt.
   */
  private launch(run: AgentRun, proc: LiveRun["proc"], stdin: string, runtime: ProviderRuntime, parser: StreamParser, ready: Promise<void>): void {
    void ready.then(() => {
      this.writeStdin(proc, run.id, `\n${stdin}`);
      if (!runtime.driver.interactive) void proc.stdin.end();
    });

    const entry: LiveRun = {
      run,
      runtime,
      events: [],
      shells: new Map(),
      proc,
      listeners: new Set(),
      stderr: new RingBuffer<string>(STDERR_LINES),
      result: null,
      backgroundAgents: 0,
      cancelRequested: false,
      questions: [],
      stdinTimer: null,
      finished: Promise.resolve(run),
    };
    this.live.set(run.id, entry);
    this.commit(run);
    this.logger.info("agent run started", { id: run.id, agent: run.agent, provider: runtime.id, project: run.projectId ?? undefined, pid: proc.pid });
    entry.finished = this.watch(entry, parser);
  }

  private async writeTitle(id: string, request: RunTitleRequest): Promise<void> {
    let title: string | null = null;
    try {
      title = await generateRunTitle(request);
    } catch (error) {
      this.logger.debug("run title failed", { id, error });
    }
    if (!title) return;
    const entry = this.live.get(id);
    const run = entry ? entry.run : this.repos.agentRuns.get(id);
    if (!run || run.title === title) return;
    run.title = title;
    this.commit(run);
  }

  private async watch(entry: LiveRun, parser: StreamParser): Promise<AgentRun> {
    // A resumed chat can replay queued input (e.g. a notice about a background shell of the previous
    // process) as its own turn before the prompt: that turn's result is followed by another init.
    // Background agents wake Claude for another turn when they finish, so a result given while any
    // is still at work is held until they are done and the turn they start has its own result.
    let report: (() => void) | null = null;
    let resulted = Promise.resolve();
    const armResult = () => (resulted = new Promise<void>((resolve) => (report = resolve)));
    const reported = () => {
      report?.();
      report = null;
    };
    armResult();
    const stdout = this.readLines(entry.proc.stdout, new LineSplitter({ maxLineChars: MAX_NDJSON_LINE_CHARS, collapseCarriageReturns: false }), (line) => {
      const update = parser.parseLine(line);
      if (!update || !this.live.has(entry.run.id)) return;
      if (update.sessionId && update.sessionId !== entry.run.sessionId && update.sessionId !== entry.run.forkedFromSessionId) {
        entry.run.sessionId = update.sessionId;
        this.commit(entry.run);
      }
      if (update.turnStarted) this.keepStdin(entry);
      if (update.turnStarted && entry.result) {
        entry.result = null;
        if (!report) armResult();
      }
      for (const body of update.events) this.emit(entry, body);
      if (update.backgroundAgents !== undefined) {
        entry.backgroundAgents = update.backgroundAgents;
        if (entry.backgroundAgents === 0 && entry.result) reported();
      }
      if (update.result) {
        entry.result = update.result;
        this.closeStdin(entry, update.result.turns === 0 ? REPLAY_GRACE_MS : 0);
        if (entry.backgroundAgents === 0) reported();
        else this.logger.info("agent run answered; waiting on background agents", { id: entry.run.id, agents: entry.backgroundAgents });
      }
      if (update.toolRequest) this.toolRequested(entry, update.toolRequest);
      if (update.withdrawnRequest) this.removeQuestion(entry, update.withdrawnRequest);
    });
    const stderr = this.readLines(entry.proc.stderr, new LineSplitter(), (line) => {
      if (line.trim()) entry.stderr.push(line);
    });

    const exited = entry.proc.exited.then(() => true);
    while (true) {
      const current = resulted;
      if (await Promise.race([exited, current.then(() => false)])) break;
      if (await Promise.race([exited, current.then(() => Bun.sleep(RESULT_EXIT_GRACE_MS)).then(() => false)])) break;
      if (resulted !== current) continue;
      if (!entry.cancelRequested) return this.settleLingering(entry, exited);
      break;
    }

    await exited;
    if (!entry.cancelRequested) {
      await reapGroup(entry.proc.pid, this.stopGraceMs, (leftovers) => {
        this.logger.info("agent run left processes behind", { id: entry.run.id, count: leftovers.length });
        this.emit(entry, { kind: "system", text: describeLeftovers(leftovers) });
      });
    }
    await Promise.race([Promise.all([stdout, stderr]), Bun.sleep(READER_GRACE_MS)]);
    const finished = !entry.result && !entry.cancelRequested ? parser.finish?.() : null;
    if (finished) {
      for (const body of finished.events) this.emit(entry, body);
      entry.result = finished.result;
    }
    return this.settle(entry);
  }

  /** Claude answered but stays up for its background shells: the run ends now, the process is watched until it exits. */
  private settleLingering(entry: LiveRun, exited: Promise<boolean>): AgentRun {
    const { run, proc, shells } = entry;
    this.trackShells(entry);
    const lingering: LingeringRun = { runId: run.id, sessionId: run.sessionId, proc, shells };
    this.lingering.set(run.id, lingering);
    this.logger.info("agent run answered; claude stays up for background shells", { id: run.id, pid: proc.pid });
    void exited.then(async () => {
      await reapGroup(proc.pid, this.stopGraceMs, (leftovers) => {
        this.logger.info("agent run left processes behind", { id: run.id, count: leftovers.length });
      });
      this.lingering.delete(run.id);
    });
    return this.settle(entry);
  }

  private settle(entry: LiveRun): AgentRun {
    const { run, result, proc } = entry;
    this.closeStdin(entry, 0);
    entry.questions = [];
    run.pendingQuestion = null;
    run.endedAt = nowIso();
    if (entry.cancelRequested) {
      run.state = "cancelled";
      run.error = "Cancelled";
    } else if (result) {
      run.state = result.isError ? "failed" : "succeeded";
      run.result = result.result;
      run.usage = result.usage;
      run.error = result.isError ? (result.result ?? result.subtype ?? `${entry.runtime.name} reported an error`) : null;
    } else {
      run.state = "failed";
      const stderrTail = entry.runtime.redact(entry.stderr.toArray().join("\n").trim());
      run.error = stderrTail || `${entry.runtime.name} exited with code ${proc.exitCode ?? proc.signalCode ?? "unknown"} without a result`;
    }
    if (entry.cancelRequested || !result) this.emit(entry, { kind: "system", text: run.state === "cancelled" ? "Run cancelled" : `Run failed: ${run.error}` });
    this.live.delete(run.id);
    entry.listeners.clear();
    this.commit(run);
    this.logger.info("agent run ended", { id: run.id, state: run.state });
    return { ...run };
  }

  /** Claude waits for more input until stdin closes, so it has to close once the prompt is answered. */
  private closeStdin(entry: LiveRun, delayMs: number): void {
    if (!entry.runtime.driver.interactive) return;
    this.keepStdin(entry);
    const close = () => {
      try {
        void Promise.resolve(entry.proc.stdin.end()).catch(() => undefined);
      } catch (error) {
        this.logger.debug("closing claude's stdin failed", { id: entry.run.id, error });
      }
    };
    if (delayMs === 0) close();
    else entry.stdinTimer = setTimeout(close, delayMs);
  }

  private keepStdin(entry: LiveRun): void {
    if (entry.stdinTimer) clearTimeout(entry.stdinTimer);
    entry.stdinTimer = null;
  }

  private reply(entry: LiveRun, requestId: string, response: Record<string, unknown>): void {
    const message = { type: "control_response", response: { subtype: "success", request_id: requestId, response } };
    this.writeStdin(entry.proc, entry.run.id, `${JSON.stringify(message)}\n`);
  }

  /** The agent may be gone already (cancelled, crashed); its exit settles the run, so a broken pipe is only logged. */
  private writeStdin(proc: LiveRun["proc"], id: string, text: string): void {
    const failed = (error: unknown) => this.logger.debug("writing to the agent failed", { id, error });
    try {
      void Promise.resolve(proc.stdin.write(text)).catch(failed);
      void Promise.resolve(proc.stdin.flush()).catch(failed);
    } catch (error) {
      failed(error);
    }
  }

  /** Questions wait for the user; any other tool that needs permission is refused, as runs have no permission prompt. */
  private toolRequested(entry: LiveRun, { id, tool, input }: ToolRequest): void {
    const parsed = tool === ASK_TOOL ? AgentQuestionSchema.safeParse({ id, questions: input.questions }) : null;
    if (!parsed?.success) {
      const message = parsed ? "The questions could not be shown to the user." : `Claude requested permissions to use ${tool}, but you haven't granted it yet.`;
      this.reply(entry, id, { behavior: "deny", message });
      return;
    }
    entry.questions.push({ question: parsed.data, input });
    this.showQuestion(entry);
  }

  private removeQuestion(entry: LiveRun, questionId: string): void {
    entry.questions = entry.questions.filter(({ question }) => question.id !== questionId);
    this.showQuestion(entry);
  }

  private showQuestion(entry: LiveRun): void {
    const next = entry.questions[0]?.question ?? null;
    if ((entry.run.pendingQuestion?.id ?? null) === (next?.id ?? null)) return;
    entry.run.pendingQuestion = next;
    this.commit(entry.run);
  }

  /** Hands the user's answers to the waiting run; `answers: null` skips the questions and lets Claude go on. */
  answer(id: string, { questionId, answers }: AnswerAgentQuestion): AgentRun {
    const entry = this.live.get(id);
    if (!entry && !this.repos.agentRuns.get(id)) throw notFound(`Agent run ${id} not found`);
    const pending = entry?.questions.find(({ question }) => question.id === questionId);
    if (!entry || !pending || entry.cancelRequested) throw conflict("This question is no longer waiting for an answer");
    if (answers === null) {
      this.reply(entry, questionId, { behavior: "deny", message: SKIPPED_MESSAGE });
    } else {
      const { questions } = pending.question;
      if (answers.length !== questions.length) throw badRequest("Answer every question");
      if (questions.some((item, index) => !item.multiSelect && answers[index]!.length !== 1)) throw badRequest("Pick one answer for a single-choice question");
      const byQuestion = Object.fromEntries(questions.map((item, index) => [item.question, answers[index]!.join(", ")]));
      this.reply(entry, questionId, { behavior: "allow", updatedInput: { ...pending.input, answers: byQuestion } });
    }
    this.removeQuestion(entry, questionId);
    return { ...entry.run };
  }

  private async readLines(stream: ReadableStream<Uint8Array>, splitter: LineSplitter, onLine: (line: string) => void): Promise<void> {
    const reader = stream.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const line of splitter.push(value)) onLine(line);
      }
    } catch (error) {
      this.logger.debug("agent stream read failed", { error });
    }
    for (const line of splitter.flush()) onLine(line);
  }

  /** Calls back when a running agent writes text or uses a tool. Returns the unsubscribe function. */
  onReply(listener: () => void): () => void {
    this.replyListeners.add(listener);
    return () => this.replyListeners.delete(listener);
  }

  /** Latest text of a running agent. */
  lastReply(id: string): string | null {
    const event = this.live.get(id)?.events.findLast((candidate) => candidate.kind === "text");
    return event?.kind === "text" ? event.text : null;
  }

  /** Tool calls of a running agent so far, and the one it is on. */
  progress(id: string): ReturnType<typeof islandProgress> {
    return islandProgress(this.live.get(id)?.events);
  }

  private emit(entry: LiveRun, body: AgentEventBody): void {
    const event = toEvent(body, entry.events.length + 1, nowIso());
    entry.events.push(event);
    this.repos.appendAgentEvent(entry.run.id, event);
    for (const listener of entry.listeners) {
      try {
        listener(event);
      } catch (error) {
        this.logger.warn("agent event listener failed", { id: entry.run.id, error });
      }
    }
    if (event.kind === "text" || event.kind === "tool_use") for (const listener of this.replyListeners) listener();
  }

  get(id: string): AgentRunDetail {
    const entry = this.live.get(id);
    if (entry) return { ...entry.run, events: [...entry.events] };
    const run = this.repos.agentRuns.get(id);
    if (!run) throw notFound(`Agent run ${id} not found`);
    return { ...run, events: this.repos.agentEvents(id) };
  }

  list(filter: { projectId?: string; archived?: boolean; all?: boolean } = {}): AgentRun[] {
    return this.repos.agentRunList({ projectId: filter.projectId, archived: filter.archived ?? false, all: filter.all }).map((run) => {
      const entry = this.live.get(run.id);
      return entry ? { ...entry.run } : run;
    });
  }

  search(query: string, limit: number): AgentRunSearch {
    return searchMessages(this.repos, query, limit, (run) => {
      const entry = this.live.get(run.id);
      return entry ? { ...entry.run } : run;
    });
  }

  /** Replays stored events, then (for live runs) streams new ones. Returns the unsubscribe function. */
  follow(id: string, onEvent: AgentEventListener): { run: AgentRun; unsubscribe: () => void } {
    const detail = this.get(id);
    const { events, ...run } = detail;
    for (const event of events) onEvent(event);
    const entry = this.live.get(id);
    if (!entry) return { run, unsubscribe: () => {} };
    entry.listeners.add(onEvent);
    return { run, unsubscribe: () => entry.listeners.delete(onEvent) };
  }

  /**
   * Shells Claude has started in a run, including ones that ended since first seen. A finished run
   * still lists the shells of an earlier turn of the same chat whose claude process stays up for them.
   */
  shells(id: string): AgentShell[] {
    return this.shellHosts(id).flatMap((host) => this.trackShells(host)).map(({ logPath: _logPath, ...shell }) => shell);
  }

  async shellLog(id: string, shellId: string): Promise<AgentShellLog> {
    const shell = this.shellHosts(id)
      .map((host) => host.shells.get(shellId))
      .find((found) => found !== undefined);
    if (!shell) throw notFound(`Shell ${shellId} not found in agent run ${id}`);
    return readShellLog(shell.logPath);
  }

  private shellHosts(id: string): ShellHost[] {
    const entry = this.live.get(id);
    const sessionId = entry ? entry.run.sessionId : (this.repos.agentRuns.get(id)?.sessionId ?? null);
    const lingering = [...this.lingering.values()].filter((host) => host.runId === id || (sessionId !== null && host.sessionId === sessionId));
    return entry ? [entry, ...lingering] : lingering;
  }

  private trackShells(host: ShellHost): TrackedShell[] {
    const found = discoverShells(host.proc.pid);
    const runningIds = new Set(found.map((shell) => shell.id));
    for (const shell of host.shells.values()) shell.running = runningIds.has(shell.id);
    for (const { id: shellId, command, logPath } of found) host.shells.set(shellId, { id: shellId, command, logPath, running: true });
    for (const shell of host.shells.values()) {
      if (host.shells.size <= MAX_TRACKED_SHELLS) break;
      if (!shell.running) host.shells.delete(shell.id);
    }
    return [...host.shells.values()];
  }

  /** SIGTERM to the run's process group (SIGKILL after the grace period); `SIGKILL` kills it at once, also mid-cancel. */
  async cancel(id: string, signal: StopSignal = DEFAULT_STOP_SIGNAL): Promise<AgentRun> {
    const entry = this.live.get(id);
    if (!entry) {
      const { events: _events, ...run } = this.get(id);
      return run;
    }
    if (signal === "SIGKILL") {
      entry.cancelRequested = true;
      await terminateGroup(entry.proc.pid, entry.proc.exited, 0, "SIGKILL");
    } else if (!entry.cancelRequested) {
      entry.cancelRequested = true;
      await terminateGroup(entry.proc.pid, entry.proc.exited, this.stopGraceMs);
    }
    return entry.finished;
  }

  private setNeedsMe(id: string, needsMe: boolean): void {
    const run = this.live.get(id)?.run ?? this.repos.agentRuns.get(id);
    if (!run || Boolean(run.needsMe) === needsMe) return;
    run.needsMe = needsMe;
    this.commit(run);
  }

  /** The mark belongs to the chat and sits on its newest run, so `id` may be any of its turns. */
  mark(id: string, { needsMe }: MarkAgentRun): AgentRun {
    const ids = this.repos.chatRunIds(id);
    const newest = ids.at(-1);
    if (!newest) throw notFound(`Agent run ${id} not found`);
    for (const turn of ids) this.setNeedsMe(turn, needsMe && turn === newest);
    const { events: _events, ...run } = this.get(newest);
    return run;
  }

  /** Running runs are skipped; publishes `agent.updated` for every run whose archived state changed. */
  archive(input: ArchiveAgentRuns): AgentRunBatchResult {
    const target = "ids" in input ? { ids: input.ids } : { all: true as const, projectId: input.projectId };
    const changed = this.repos.setAgentRunsArchived(target, input.archived ? nowIso() : null, [...this.live.keys()]);
    for (const run of changed) this.hub.publish({ type: "agent.updated", run });
    return { count: changed.length };
  }

  /** Permanently removes finished runs and their events; running runs are skipped. */
  delete(input: DeleteAgentRuns): AgentRunBatchResult {
    const ids = this.repos.deleteAgentRuns(input, [...this.live.keys()]);
    if (ids.length > 0) {
      this.hub.publish({ type: "agent.deleted", ids });
      this.logger.info("agent runs deleted", { count: ids.length });
    }
    return { count: ids.length };
  }

  running(): AgentRun[] {
    return [...this.live.values()].map((entry) => ({ ...entry.run }));
  }

  runningCount(): number {
    return this.live.size;
  }

  /** Pid (and process group) of a live run's claude process. */
  pidOf(id: string): number | null {
    return this.live.get(id)?.proc.pid ?? null;
  }

  async shutdown(): Promise<void> {
    await Promise.all([
      ...[...this.live.values()].map(async (entry) => {
        entry.cancelRequested = true;
        await terminateGroup(entry.proc.pid, entry.proc.exited, 2_000);
        await Promise.race([entry.finished, Bun.sleep(READER_GRACE_MS * 2)]);
      }),
      ...[...this.lingering.values()].map((host) => terminateGroup(host.proc.pid, host.proc.exited, 2_000)),
    ]);
  }

  private commit(run: AgentRun): void {
    this.repos.agentRuns.save(run);
    this.hub.publish({ type: "agent.updated", run: { ...run } });
  }
}
