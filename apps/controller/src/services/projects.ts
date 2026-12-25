import { lstatSync, mkdirSync, readdirSync, readlinkSync, realpathSync, rmdirSync, rmSync, symlinkSync, unlinkSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { basename, join, resolve } from "node:path";
import {
  isValidProjectId,
  projectIdFromName,
  REDACTED,
  type CreateProject,
  type CreateProjectResponse,
  type DeletedProject,
  type GitDetails,
  type GitDiff,
  type Project,
  type ProjectGitResult,
  type RunProjectGit,
} from "@tesseract/protocol";
import { mapLimit } from "../core/concurrency";
import { badRequest, conflict, HttpError, notFound, unavailable } from "../core/errors";
import { childEnv, run } from "../core/exec";
import { isInside, locateConfiguredProject, realpathOrNull, requireProjectId, type ProjectLocation } from "../core/paths";
import { entryKind, forgetProjectLinks, linkTarget, projectLinks, type ProjectLink } from "../core/project-links";
import { forgetRemoved, rememberRemoved } from "../core/removed-projects";
import { nowIso } from "../core/time";
import type { EventHub } from "../core/events";
import type { Logger } from "../core/logger";
import type { Repositories } from "../db/repositories";
import type { Config } from "../config";
import { redactSecrets } from "./confidential";
import { detectProject } from "./project-detect";
import { requireAllowedDirectory } from "./host-folders";
import type { GitService } from "./git";
import type { ProcessService } from "./processes";
import type { SyncBackService } from "./sync-back";

const GIT_INIT_TIMEOUT_MS = 10_000;
const TRASH_MOVE_TIMEOUT_MS = 10 * 60_000;
const MAX_LINK_SUFFIX = 99;
const DESCRIBE_CONCURRENCY = 8;
const SYNC_FORMATS = { "application/x-tar": [], "application/gzip": ["-z"] } as const;

export type SyncFormat = keyof typeof SYNC_FORMATS;
export const isSyncFormat = (value: string): value is SyncFormat => Object.hasOwn(SYNC_FORMATS, value);

/** A confidential project's id is its pseudonym: one equal to its folder's or repository's name would give the real name away. */
function revealsSource(id: string, input: Pick<CreateProject, "path" | "gitUrl">): boolean {
  const sources = [input.path, input.gitUrl?.replace(/\.git\/?$/, "")].filter((value): value is string => Boolean(value));
  return sources.some((source) => projectIdFromName(basename(source.replace(/[/:]+$/, "").replace(/:/g, "/"))) === id);
}

function neutralProjectId(): string {
  return `confidential-${randomBytes(3).toString("hex")}`;
}

/** Running work inside a project, as short labels ("process npm run dev"). */
export type ActiveWork = (projectId: string) => string[];

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export class ProjectService {
  constructor(
    private readonly config: Config,
    private readonly git: GitService,
    private readonly hub: EventHub,
    private readonly processes: ProcessService,
    private readonly syncBack: SyncBackService,
    private readonly repos: Repositories,
    private readonly logger: Logger,
    private readonly activeWork: ActiveWork = () => [],
    private readonly claudeAccountOf: (projectId: string) => string | null = (projectId) => repos.projectClaudeAccount(projectId),
  ) {}

  require(id: string): ProjectLocation {
    const location = locateConfiguredProject(this.config, id);
    if (!location.exists) throw notFound(`Project ${location.id} not found`);
    return location;
  }

  /** 409 while processes, builds, terminals or agent runs use the project. */
  assertNoActiveWork(id: string): void {
    const busy = this.activeWork(id);
    if (busy.length > 0) throw conflict(`Stop ${busy.join(", ")} in project ${id} first`);
  }

  ids(): string[] {
    let entries;
    try {
      entries = readdirSync(this.config.projectsDir, { withFileTypes: true });
    } catch {
      return [];
    }
    return entries
      .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
      .map((entry) => entry.name)
      .filter((name) => {
        try {
          return locateConfiguredProject(this.config, name).id === name;
        } catch {
          return false;
        }
      })
      .sort();
  }

  count(): number {
    return this.ids().length;
  }

  async list(): Promise<Project[]> {
    return mapLimit(this.ids(), DESCRIBE_CONCURRENCY, (id) => this.describe(this.require(id)));
  }

  async get(id: string): Promise<Project> {
    return this.describe(this.require(id));
  }

  isConfidential(id: string): boolean {
    return this.repos.isConfidential(id);
  }

  /** One-way: nothing in the API clears the mark. */
  markConfidential(id: string): void {
    this.repos.markConfidential(id, nowIso());
  }

  /** Pins the project to a Claude account (null follows the default); callers validate the account. */
  async setClaudeAccount(id: string, accountId: string | null): Promise<Project> {
    const location = this.require(id);
    this.repos.setProjectClaudeAccount(location.id, accountId, nowIso());
    const project = await this.describe(location);
    this.hub.publish({ type: "project.updated", project });
    return project;
  }

  /** Display name only: the directory and id stay, so host sync, runs and processes keep working. Null restores the detected name. */
  async rename(id: string, name: string | null): Promise<Project> {
    const location = this.require(id);
    this.repos.setProjectName(location.id, name, nowIso());
    const project = await this.describe(location);
    this.hub.publish({ type: "project.updated", project });
    return project;
  }

  /** Only the apps' lists change: the project keeps running and stays reachable by id. */
  async setHidden(id: string, hidden: boolean): Promise<Project> {
    const location = this.require(id);
    this.repos.setProjectHidden(location.id, hidden, nowIso());
    const project = await this.describe(location);
    this.hub.publish({ type: "project.updated", project });
    return project;
  }

  async setColor(id: string, color: string | null): Promise<Project> {
    const location = this.require(id);
    this.repos.setProjectColor(location.id, color, nowIso());
    const project = await this.describe(location);
    this.hub.publish({ type: "project.updated", project });
    return project;
  }

  async gitDetails(id: string): Promise<GitDetails> {
    const location = this.require(id);
    const details = await this.git.details(location.path);
    if (!details) throw notFound(`Project ${location.id} is not a git repository`);
    if (!this.isConfidential(location.id)) return details;
    return { ...details, log: details.log.map((commit) => ({ ...commit, subject: redactSecrets(commit.subject), author: REDACTED })) };
  }

  async gitDiff(id: string): Promise<GitDiff> {
    const location = this.require(id);
    const diff = await this.git.diff(location.path);
    if (!diff) throw notFound(`Project ${location.id} is not a git repository`);
    return this.isConfidential(location.id) ? { ...diff, patch: redactSecrets(diff.patch) } : diff;
  }

  async runGit(id: string, input: RunProjectGit): Promise<ProjectGitResult> {
    const location = this.require(id);
    return { action: input.action, output: await this.git.act(location.path, input.action, input.message) };
  }

  private spawnClone(id: string, cwd: string, input: CreateProject, onExit: (ok: boolean) => void): string {
    return this.processes.spawn({
      projectId: id,
      name: `git clone ${id}`,
      command: ["git", "clone", "--progress", ...(input.branch ? ["--branch", input.branch] : []), "--", input.gitUrl!, "."],
      cwd,
      env: { GIT_TERMINAL_PROMPT: "0" },
      onExit: (info) => onExit(info.exitCode === 0),
    }).id;
  }

  private async gitInit(id: string, cwd: string): Promise<void> {
    const init = await run(["git", "init", "-q"], { cwd, timeoutMs: GIT_INIT_TIMEOUT_MS });
    if (!init.ok) this.logger.warn("git init failed", { project: id, stderr: init.stderr.trim() || init.error });
  }

  private async created(id: string, processId?: string): Promise<CreateProjectResponse> {
    const project = await this.get(id);
    this.hub.publish({ type: "project.updated", project });
    return processId === undefined ? { project } : { project, processId };
  }

  /** Links a folder of the user in place; the same folder keeps its project, another one with the same name gets `-2`, `-3`, … */
  private async linkFolder(base: string, input: CreateProject): Promise<CreateProjectResponse> {
    const path = await requireAllowedDirectory(this.config, input.path!);
    const workspace = realpathOrNull(this.config.workspace) ?? this.config.workspace;
    if (path === realpathOrNull(this.config.home)) throw badRequest("The home folder itself cannot be a project");
    if (isInside(workspace, path) || isInside(path, workspace)) throw badRequest("That folder belongs to Tesseract itself");
    const existing = projectLinks(this.config.projectsDir).find((link) => link.path === path);
    if (existing) {
      forgetRemoved(this.config.dataDir, existing);
      this.repos.forgetDiscovered(existing.id);
      if (input.confidential) this.markConfidential(existing.id);
      return this.created(existing.id);
    }
    const id = this.freeId(base);
    const entry = join(this.config.projectsDir, id);
    this.link(entry, path);
    try {
      if (input.confidential) this.markConfidential(id);
      const response = await this.created(id);
      forgetRemoved(this.config.dataDir, { id, path });
      return response;
    } catch (error) {
      this.unlink(entry);
      throw error;
    }
  }

  /**
   * Links a folder a Claude Code chat ran in (host runtime, ADR 0018); the caller has checked it is allowed, not linked
   * and not removed. Name collisions get `-2`, `-3`, … like `linkFolder`. The removed-projects record is left alone.
   */
  async adopt(path: string): Promise<Project> {
    const id = this.freeId(projectIdFromName(basename(path)) ?? "project");
    this.link(join(this.config.projectsDir, id), path);
    this.repos.markDiscovered(id, path, nowIso());
    const project = await this.get(id);
    this.hub.publish({ type: "project.updated", project });
    return project;
  }

  private freeId(base: string): string {
    for (let attempt = 1; attempt <= MAX_LINK_SUFFIX; attempt += 1) {
      const id = attempt === 1 ? base : `${base}-${attempt}`;
      if (!isValidProjectId(id)) break;
      if (entryKind(join(this.config.projectsDir, id)) === "missing") return id;
    }
    throw conflict(`Too many projects named ${base}`);
  }

  private link(entry: string, target: string): void {
    try {
      symlinkSync(target, entry, "dir");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") throw conflict(`Project ${basename(entry)} already exists`);
      throw error;
    }
    forgetProjectLinks(this.config.projectsDir);
  }

  private unlink(entry: string): void {
    if (entryKind(entry) === "link") unlinkSync(entry);
    forgetProjectLinks(this.config.projectsDir);
  }

  /** A link whose folder is gone, e.g. on a drive that is not mounted. */
  private isDangling(entry: string): boolean {
    return entryKind(entry) === "link" && linkTarget(entry) === null;
  }

  /** Makes `<projectsRoot>/<id>`, or takes it when it is an empty directory; `made` tells which. */
  private prepareTarget(id: string): { path: string; made: boolean } {
    const target = join(this.config.projectsRoot, id);
    const failed = (error: unknown) => unavailable(`Could not create ${target}: ${(error as NodeJS.ErrnoException).code ?? "unknown error"}`);
    try {
      mkdirSync(this.config.projectsRoot, { recursive: true });
    } catch (error) {
      throw failed(error);
    }
    try {
      mkdirSync(target);
      return { path: realpathSync(target), made: true };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw failed(error);
    }
    const stats = lstatSync(target, { throwIfNoEntry: false });
    let empty = false;
    try {
      empty = stats?.isDirectory() === true && readdirSync(target).length === 0;
    } catch {}
    if (!empty) throw conflict(`${target} already exists and is not empty`);
    return { path: realpathSync(target), made: false };
  }

  private async createOnHost(base: string, input: CreateProject): Promise<CreateProjectResponse> {
    if (input.path !== undefined) return this.linkFolder(base, input);
    const id = this.isDangling(join(this.config.projectsDir, base)) ? this.freeId(base) : base;
    const entry = join(this.config.projectsDir, id);
    if (entryKind(entry) !== "missing") throw conflict(`Project ${id} already exists`);
    const target = this.prepareTarget(id);
    /** `rmdir` refuses a directory with anything in it, so only an empty one we made can go. */
    const undo = () => {
      if (linkTarget(entry) === target.path) this.unlink(entry);
      if (!target.made) return;
      try {
        rmdirSync(target.path);
      } catch {}
    };
    const cloned = (ok: boolean) => {
      if (ok || !this.isEmpty(target.path)) return void this.publish(id);
      undo();
      this.hub.publish({ type: "project.deleted", id });
    };
    try {
      this.link(entry, target.path);
      forgetRemoved(this.config.dataDir, { id, path: target.path });
      if (input.confidential) this.markConfidential(id);
      if (input.gitUrl) {
        const project = await this.get(id);
        this.hub.publish({ type: "project.updated", project });
        return { project, processId: this.spawnClone(id, target.path, input, cloned) };
      }
      await this.gitInit(id, target.path);
      return await this.created(id);
    } catch (error) {
      undo();
      throw error;
    }
  }

  private isEmpty(path: string): boolean {
    try {
      return readdirSync(path).length === 0;
    } catch {
      return false;
    }
  }

  async create(input: CreateProject): Promise<CreateProjectResponse> {
    const named = projectIdFromName(input.name);
    if (!named) throw badRequest("Project name must contain letters or digits");
    const id = input.confidential && revealsSource(named, input) ? neutralProjectId() : named;
    if (this.config.runtime === "host") return this.createOnHost(id, input);
    if (input.path !== undefined) throw badRequest("A sandbox cannot open a folder of the host; use direct access");
    const location = locateConfiguredProject(this.config, id);
    if (location.exists) throw conflict(`Project ${id} already exists`);
    try {
      mkdirSync(location.path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") throw conflict(`Project ${id} already exists`);
      throw error;
    }
    if (input.confidential) this.markConfidential(id);
    if (input.gitUrl) return this.created(id, this.spawnClone(id, location.path, input, () => void this.publish(id)));
    await this.gitInit(id, location.path);
    return this.created(id);
  }

  /**
   * Extracts a tar archive over `<projectsDir>/<id>`, creating the directory when missing. Files the archive lacks are kept.
   * `confidential` marks the project before anything is extracted or described.
   */
  async sync(
    id: string,
    format: SyncFormat,
    archive: ReadableStream<Uint8Array>,
    options: { confidential?: boolean } = {},
  ): Promise<{ project: Project; created: boolean }> {
    if (this.config.runtime === "host") throw badRequest("Direct access works on the repository itself, so there is nothing to sync");
    const location = locateConfiguredProject(this.config, id);
    const created = !location.exists;
    if (created) mkdirSync(location.path, { recursive: true });
    if (options.confidential) this.markConfidential(location.id);
    const tar = Bun.spawn(["tar", "-x", ...SYNC_FORMATS[format], "-f", "-", "-C", location.path, "--no-same-owner"], {
      env: childEnv(),
      stdin: "pipe",
      stdout: "ignore",
      stderr: "pipe",
    });
    try {
      for await (const chunk of archive) {
        tar.stdin.write(chunk);
        await tar.stdin.flush();
      }
    } catch (error) {
      tar.kill("SIGKILL");
      if (created) rmSync(location.path, { recursive: true, force: true });
      throw error;
    } finally {
      try {
        await tar.stdin.end();
      } catch {}
    }
    const [stderr, code] = await Promise.all([new Response(tar.stderr).text(), tar.exited]);
    if (code !== 0) {
      if (created) rmSync(location.path, { recursive: true, force: true });
      throw badRequest(`Could not extract the archive: ${stderr.trim().split("\n").at(-1) || `tar exited with ${code}`}`);
    }
    try {
      await this.syncBack.recordBaseline(location.id);
    } catch (error) {
      this.logger.warn("could not record the sync-back baseline", { project: location.id, error });
    }
    const project = await this.get(location.id);
    this.hub.publish({ type: "project.updated", project });
    return { project, created };
  }

  /**
   * Moves `<projectsDir>/<id>` to `<trashDir>/<id>-<timestamp>`; the host copy is never touched.
   * Without `force`, refuses (409) a project with changes not synced back to the host, or one that never came from a host.
   * A host runtime project is only a link, so it is unlinked without those checks and its repository stays.
   */
  async remove(id: string, options: { force?: boolean } = {}): Promise<DeletedProject> {
    const location = this.removable(id);
    this.assertNoActiveWork(location.id);
    this.syncBack.assertIdle(location.id);
    if (!options.force && this.config.runtime === "sandbox") {
      const { baselineAt, changes } = await this.syncBack.changes(location.id);
      if (baselineAt === null) throw conflict(`Project ${location.id} was never synced from a host, so the sandbox has the only copy`);
      if (changes.length > 0) throw conflict(`Project ${location.id} has ${plural(changes.length, "change")} not synced back to the host`);
    }
    const trashPath = await this.takeOut(location);
    this.repos.setProjectName(location.id, null, nowIso());
    this.repos.setProjectHidden(location.id, false, nowIso());
    this.repos.setProjectColor(location.id, null, nowIso());
    this.repos.forgetDiscovered(location.id);
    try {
      await this.syncBack.forget(location.id);
    } catch (error) {
      this.logger.warn("could not drop the sync-back baseline", { project: location.id, error });
    }
    this.logger.info("project removed", { project: location.id, trashPath });
    this.hub.publish({ type: "project.deleted", id: location.id });
    return { id: location.id, trashPath };
  }

  /** `require`, but a dangling link of the host runtime counts too. */
  private removable(id: string): ProjectLocation {
    const entry = join(this.config.projectsDir, requireProjectId(id));
    if (this.config.runtime !== "host" || !this.isDangling(entry)) return this.require(id);
    return { id: basename(entry), path: resolve(this.config.projectsDir, readlinkSync(entry)), exists: true };
  }

  /** The ids of every linked project whose folder contains, equals or lies in this project's folder. */
  overlapping(location: ProjectLocation): ProjectLink[] {
    if (this.config.runtime !== "host") return [{ id: location.id, path: location.path }];
    return projectLinks(this.config.projectsDir).filter((link) => isInside(link.path, location.path) || isInside(location.path, link.path));
  }

  /** A link is only unlinked; a real directory moves to the trash. */
  private async takeOut(location: ProjectLocation): Promise<string> {
    const entry = join(this.config.projectsDir, location.id);
    if (this.config.runtime === "host" && entryKind(entry) === "link") {
      this.unlink(entry);
      rememberRemoved(this.config.dataDir, { id: location.id, path: location.path });
      return location.path;
    }
    mkdirSync(this.config.trashDir, { recursive: true, mode: 0o700 });
    const trashPath = join(this.config.trashDir, `${location.id}-${nowIso().replace(/[-:.]/g, "")}`);
    const moved = await run(["mv", "--", entry, trashPath], { timeoutMs: TRASH_MOVE_TIMEOUT_MS });
    if (!moved.ok) {
      throw new HttpError("internal", `Could not move project ${location.id}: ${moved.stderr.trim() || moved.error || `mv exited with ${moved.code}`}`);
    }
    return trashPath;
  }

  async publish(id: string): Promise<void> {
    try {
      this.hub.publish({ type: "project.updated", project: await this.get(id) });
    } catch (error) {
      this.logger.debug("project refresh skipped", { project: id, error });
    }
  }

  private async describe(location: ProjectLocation): Promise<Project> {
    const facts = detectProject(location.path);
    const confidential = this.isConfidential(location.id);
    const pkgName = typeof facts.pkg?.name === "string" ? facts.pkg.name.trim() : "";
    const name = this.repos.projectName(location.id) ?? (!confidential && pkgName ? pkgName : location.id);
    return {
      id: location.id,
      name,
      path: location.path,
      framework: facts.framework,
      kind: facts.kind,
      packageManager: facts.packageManager,
      scripts: facts.scripts,
      dependenciesInstalled: facts.dependenciesInstalled,
      buildTargets: facts.buildTargets,
      git: await this.git.summary(location.path),
      confidential,
      claudeAccountId: this.claudeAccountOf(location.id),
      runtime: this.config.runtime,
      source: this.repos.discoveredProjectPath(location.id) === location.path ? "claude" : "user",
      hidden: this.repos.isProjectHidden(location.id),
      color: this.repos.projectColor(location.id),
    };
  }
}
