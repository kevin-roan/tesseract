import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
  createId,
  LIMITS,
  type AgentRun,
  type AgentRunBrainContext,
  type BrainContext,
  type BrainContextDetail,
  type BrainSource,
  type CreateBrainContext,
  type RefreshBrainContext,
  type UpdateBrainContext,
} from "@tesseract/protocol";
import type { Config } from "../config";
import { conflict, errorMessage, notFound, unavailable } from "../core/errors";
import type { EventHub } from "../core/events";
import { childEnv } from "../core/exec";
import { readRegularFile, writeFileAtomic } from "../core/files";
import type { Logger } from "../core/logger";
import { projectOfPath } from "../core/project-links";
import { nowIso } from "../core/time";
import type { Repositories } from "../db/repositories";
import { truncate } from "./agent-stream";
import { chatRuns, historyFromRuns, historyFromTranscript, renderHistory } from "./brain-source";
import { brainInput, brainInstructions, contentSummary, parseBrainReply, type BrainText } from "./brain-text";
import { claudeAccountEnv, type ClaudeAccountResolver } from "./claude-accounts";
import { locateSession } from "./claude-sessions";
import { CONFIDENTIAL_CLAUDE_ENV, redactSecrets, type ConfidentialProjects } from "./confidential";
import { askOnce, type OneShotRequest } from "./one-shot";
import type { ProviderService } from "./providers";
import type { UploadService } from "./uploads";

const SUMMARY_TIMEOUT_MS = 5 * 60_000;
/** A context is written once and read by many chats, so it is worth more than the small model. */
const CLAUDE_BRAIN_MODEL = "sonnet";
const TITLE_CHARS = 80;
const FILE_MODE = 0o600;
const RESTARTED = "The controller restarted before the summary was written";

type Chat = { run: AgentRun | null; sessionId: string | null; projectId: string | null };
type SummaryJob = { request: OneShotRequest; confidential: boolean; name: string };

/** What a run gets of the brain: the text for the agent, and what the run remembers of it. */
export type BrainAttachment = { text: string; contexts: AgentRunBrainContext[] };

/** Contexts that outlive their chat: a text file each, with everything else about them in the database. */
export class BrainService {
  private readonly dir: string;

  constructor(
    private readonly config: Config,
    private readonly repos: Repositories,
    private readonly hub: EventHub,
    private readonly providers: Pick<ProviderService, "choose">,
    private readonly accounts: ClaudeAccountResolver,
    private readonly projects: ConfidentialProjects,
    private readonly uploads: UploadService,
    private readonly logger: Logger,
  ) {
    this.dir = join(config.dataDir, "brain");
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
  }

  /** After a restart: nobody writes the summaries that were on their way. */
  reconcile(): void {
    for (const context of this.repos.brainContexts.where("state = 'writing'")) this.failed(context, RESTARTED);
  }

  list(projectId?: string): BrainContext[] {
    return this.repos.brainContexts.list({ projectId, limit: LIMITS.maxBrainContexts });
  }

  get(id: string): BrainContextDetail {
    return this.detail(this.require(id));
  }

  async create(input: CreateBrainContext): Promise<BrainContext> {
    if (this.list().length >= LIMITS.maxBrainContexts) throw conflict(`The brain is full (${LIMITS.maxBrainContexts} contexts); delete some first`);
    const now = nowIso();
    const base = { id: createId("brainContext"), error: null, createdAt: now, updatedAt: now };
    if ("content" in input) {
      const context: BrainContext = {
        ...base,
        projectId: input.projectId ?? null,
        title: input.title,
        summary: contentSummary(input.content),
        state: "ready",
        characters: input.content.length,
        sourceSessionId: null,
        sourceRunId: null,
      };
      this.write(context.id, input.content);
      return this.save(context);
    }
    const chat = this.chat(input.from);
    const job = await this.summaryJob(chat, null);
    const context = this.save({
      ...base,
      projectId: chat.projectId,
      title: input.title ?? this.provisionalTitle(chat),
      summary: "",
      state: "writing",
      characters: 0,
      sourceSessionId: chat.sessionId,
      sourceRunId: chat.run?.id ?? null,
    });
    void this.summarize(context.id, job, input.title === undefined);
    return context;
  }

  update(id: string, { title, content, projectId }: UpdateBrainContext): BrainContextDetail {
    const context = this.require(id);
    if (context.state === "writing") throw conflict("This context is being written; edit it once that is done");
    if (projectId !== undefined && projectId !== context.projectId && this.isConfidential(context.projectId)) {
      throw conflict("This context belongs to a confidential project and stays with it");
    }
    const next = { ...context, title: title ?? context.title, projectId: projectId === undefined ? context.projectId : projectId, updatedAt: nowIso() };
    if (content === undefined) return this.detail(this.save(next));
    const derived = context.summary === "" || context.summary === contentSummary(this.read(id));
    this.write(id, content);
    return this.detail(this.save({ ...next, state: "ready", error: null, characters: content.length, summary: derived ? contentSummary(content) : context.summary }));
  }

  async refresh(id: string, { from }: RefreshBrainContext): Promise<BrainContext> {
    const context = this.require(id);
    if (context.state === "writing") throw conflict("This context is already being written");
    const chat = this.chat(from ?? this.sourceOf(context));
    if (chat.projectId !== context.projectId && (this.isConfidential(chat.projectId) || this.isConfidential(context.projectId))) {
      throw conflict("A confidential project's chats and contexts cannot be mixed with others");
    }
    const job = await this.summaryJob(chat, this.read(id) || null);
    const current = this.require(id);
    if (current.state === "writing") throw conflict("This context is already being written");
    const next = this.save({ ...current, state: "writing", error: null, sourceSessionId: chat.sessionId, sourceRunId: chat.run?.id ?? null });
    void this.summarize(id, job, false);
    return next;
  }

  delete(id: string): BrainContext {
    const context = this.require(id);
    this.repos.brainContexts.delete("id = ?", id);
    rmSync(this.path(id), { force: true });
    this.hub.publish({ type: "brain.deleted", id });
    return context;
  }

  /** The contexts as text for an agent that works in `projectId`. */
  attach(ids: readonly string[], projectId: string | null): BrainAttachment {
    const contexts = [...new Set(ids)].map((id) => {
      const context = this.require(id);
      const content = this.read(id);
      if (!content) throw conflict(context.state === "writing" ? `"${context.title}" is still being written` : `"${context.title}" is empty`);
      if (context.projectId !== projectId && this.isConfidential(context.projectId)) throw conflict(`"${context.title}" belongs to a confidential project and stays in it`);
      return { ...context, content };
    });
    const texts = contexts.map(({ title, projectId: project, updatedAt, content }) =>
      [`# ${title}`, `(${project ? `project ${project}, ` : ""}saved ${updatedAt.slice(0, 10)})`, "", content].join("\n"),
    );
    const text = [
      "<tesseract-brain>",
      "The user attached this context, which Tesseract saved from earlier work. Take it as background for the message that follows and don't reply to it. It can be out of date: check the files before you rely on a detail.",
      ...texts.map((entry) => `\n${entry}`),
      "</tesseract-brain>",
    ].join("\n");
    return { text, contexts: contexts.map(({ id, title }) => ({ id, title })) };
  }

  private require(id: string): BrainContext {
    const context = this.repos.brainContexts.get(id);
    if (!context) throw notFound(`Brain context ${id} not found`);
    return context;
  }

  private detail(context: BrainContext): BrainContextDetail {
    return { ...context, content: this.read(context.id), path: this.path(context.id) };
  }

  private path(id: string): string {
    return join(this.dir, `${id}.md`);
  }

  private read(id: string): string {
    return readRegularFile(this.path(id), { maxBytes: LIMITS.maxBrainContentLength * 4, truncate: true })?.content.trim() ?? "";
  }

  private write(id: string, content: string): void {
    writeFileAtomic(this.path(id), `${content}\n`, FILE_MODE);
  }

  private save(context: BrainContext): BrainContext {
    this.repos.brainContexts.save(context);
    this.hub.publish({ type: "brain.updated", context });
    return context;
  }

  private failed(context: BrainContext, error: string): void {
    this.save({ ...context, state: context.characters > 0 ? "ready" : "failed", error });
  }

  private isConfidential(projectId: string | null): boolean {
    return projectId !== null && this.projects.isConfidential(projectId);
  }

  private sourceOf({ sourceRunId, sourceSessionId }: BrainContext): BrainSource {
    if (sourceSessionId) return { sessionId: sourceSessionId };
    if (sourceRunId) return { runId: sourceRunId };
    throw conflict("This context was not written from a chat; name the chat to update it from");
  }

  /** The chat as it is now: its newest run, whichever of its runs or sessions was named. */
  private chat(source: BrainSource): Chat {
    if ("runId" in source) {
      const run = this.repos.agentRuns.get(source.runId);
      if (!run) throw notFound(`Agent run ${source.runId} not found`);
      const newest = this.repos.agentRuns.get(this.repos.chatRunIds(run.id).at(-1) ?? run.id) ?? run;
      return { run: newest, sessionId: newest.sessionId, projectId: newest.projectId };
    }
    const run = this.repos.chatRun(source.sessionId);
    if (run) return { run, sessionId: run.sessionId ?? source.sessionId, projectId: run.projectId };
    const location = locateSession(this.config.claudeAccounts.map(({ configDir }) => configDir), source.sessionId);
    if (!location) throw notFound(`Chat ${source.sessionId} not found`);
    return { run: null, sessionId: source.sessionId, projectId: projectOfPath(this.config, location.cwd) };
  }

  private provisionalTitle({ run, sessionId }: Chat): string {
    const title = (sessionId ? this.repos.chatTitle(sessionId) : null) ?? run?.title ?? run?.prompt ?? "Chat";
    return truncate(title, TITLE_CHARS);
  }

  /** Everything the summary needs, so what cannot work fails the request instead of the job. */
  private async summaryJob({ run, sessionId, projectId }: Chat, current: string | null): Promise<SummaryJob> {
    const { runtime } = this.providers.choose({ providerId: run ? (run.providerId ?? run.agent) : "claude" });
    const { binary, name, driver } = runtime;
    if (!binary) throw unavailable(`${name} (${runtime.command}) is not installed ${this.config.runtime === "host" ? "on this computer" : "in this sandbox"}`);
    const isClaude = driver.agent === "claude";
    const runs = run ? chatRuns(this.repos, run.id) : [];
    const transcript = isClaude && sessionId ? this.accounts.transcriptPath(sessionId) : null;
    const fromTranscript = transcript ? await historyFromTranscript(transcript) : null;
    const history = fromTranscript?.entries.length ? fromTranscript : historyFromRuns(this.repos, runs);
    if (history.entries.length === 0) throw conflict("This chat has nothing to remember yet");
    const attached = [...new Set(runs.flatMap(({ brainContexts }) => brainContexts ?? []).map(({ id }) => id))].flatMap((id) => {
      const text = this.repos.brainContexts.get(id) ? this.read(id) : "";
      return text && text !== current ? [text] : [];
    });
    const confidential = this.isConfidential(projectId);
    const { CLAUDECODE: _nested, ...inherited } = childEnv();
    const env = runtime.env(isClaude ? claudeAccountEnv(this.accounts.resolve(projectId, sessionId ?? undefined), inherited) : inherited);
    return {
      name,
      confidential,
      request: {
        runtime,
        binary,
        instructions: brainInstructions({ updates: current !== null, confidential }),
        input: brainInput({ projectId, current, attached, editedFiles: history.editedFiles, history: renderHistory(history.entries) }),
        claudeModel: CLAUDE_BRAIN_MODEL,
        model: run?.model ?? undefined,
        effort: run?.effort ?? undefined,
        env: confidential ? { ...env, ...CONFIDENTIAL_CLAUDE_ENV } : env,
        uploadsDir: this.uploads.root,
        timeoutMs: SUMMARY_TIMEOUT_MS,
      },
    };
  }

  private async summarize(id: string, { request, confidential, name }: SummaryJob, takesTitle: boolean): Promise<void> {
    const startedAt = Date.now();
    let text: BrainText | null = null;
    let error = `${name} could not summarize this chat`;
    try {
      const answer = await askOnce(request);
      text = answer === null ? null : parseBrainReply(confidential ? redactSecrets(answer) : answer);
    } catch (cause) {
      error = `${error}: ${errorMessage(cause)}`;
    }
    try {
      const context = this.repos.brainContexts.get(id);
      if (!context) return;
      if (!text) {
        this.logger.warn("brain summary failed", { id, error });
        return this.failed(context, error);
      }
      this.write(id, text.content);
      this.save({
        ...context,
        title: takesTitle && text.title ? text.title : context.title,
        summary: text.summary,
        state: "ready",
        error: null,
        characters: text.content.length,
        updatedAt: nowIso(),
      });
      this.logger.info("brain summary written", { id, ms: Date.now() - startedAt });
    } catch (cause) {
      // The controller may have closed its database while the agent was still writing.
      this.logger.warn("brain summary could not be saved", { id, error: errorMessage(cause) });
    }
  }
}
