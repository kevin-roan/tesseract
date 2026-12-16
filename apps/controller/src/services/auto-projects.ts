import { access, open, readdir, realpath, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import type { Config } from "../config";
import { isInside, realpathOrNull } from "../core/paths";
import { projectLinks, projectOfPath } from "../core/project-links";
import { removedPaths } from "../core/removed-projects";
import type { Logger } from "../core/logger";
import { allowedRoots, withFolderTimeout } from "./host-folders";
import type { ProjectService } from "./projects";

const INTERVAL_MS = 30_000;
/** Only chats written to within this window link their folder; old, untouched projects stay out. */
export const RECENT_CHAT_MS = 30 * 24 * 60 * 60 * 1000;
/** Claude Code writes the cwd on the first lines; a transcript is never read past this. */
const HEAD_BYTES = 64 * 1024;
const CWD_FIELD = /"cwd"\s*:\s*("(?:[^"\\]|\\.)*")/;
const TEMP_DIRS = ["/tmp", "/var/tmp", "/private/tmp", "/private/var/tmp", "/private/var/folders", "/dev/shm"];

type TranscriptCwd = { mtimeMs: number; cwd: string | null };
type ChatDir = { mtimeMs: number; files: Map<string, TranscriptCwd> };
type Root = { path: string; git: boolean };

export type AutoProjectOptions = { intervalMs?: number; recentMs?: number; now?: () => number };

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );

function cwdOf(line: string): string | null {
  try {
    const entry: unknown = JSON.parse(line);
    const cwd = typeof entry === "object" && entry !== null ? (entry as { cwd?: unknown }).cwd : null;
    return typeof cwd === "string" && isAbsolute(cwd) ? cwd : null;
  } catch {
    return null;
  }
}

/** The cwd of a transcript from its first `HEAD_BYTES`; a first line longer than that is searched as text. */
export async function transcriptCwd(path: string): Promise<string | null> {
  const handle = await open(path, "r");
  let text: string;
  try {
    const buffer = new Uint8Array(HEAD_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, HEAD_BYTES, 0);
    text = new TextDecoder().decode(buffer.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
  const lines = text.split("\n");
  const partial = lines.pop() ?? "";
  for (const line of lines) {
    const cwd = cwdOf(line);
    if (cwd) return cwd;
  }
  const match = CWD_FIELD.exec(partial)?.[1];
  if (!match) return null;
  try {
    const cwd: unknown = JSON.parse(match);
    return typeof cwd === "string" && isAbsolute(cwd) ? cwd : null;
  } catch {
    return null;
  }
}

/**
 * Host runtime (ADR 0018): links the folders Claude Code chats ran in as projects. Each chat's cwd maps to its git
 * toplevel (else the folder itself) inside the home or the projects root. Chats that already belong to a project
 * (`projectOfPath`, including the monorepo root rule) and folders the user removed are left alone.
 */
export class AutoProjectService {
  /** Per `<configDir>/projects/<encoded-cwd>`: its mtime and the cwd of each transcript, read once. */
  private readonly dirs = new Map<string, ChatDir>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private running: Promise<string[]> | null = null;

  constructor(
    private readonly config: Config,
    private readonly projects: ProjectService,
    private readonly logger: Logger,
    private readonly options: AutoProjectOptions = {},
  ) {}

  start(): void {
    if (!this.config.autoProjects || this.timer) return;
    void this.discover();
    this.timer = setInterval(() => void this.discover(), this.options.intervalMs ?? INTERVAL_MS);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** One pass; returns the ids of the projects it linked. Concurrent callers share the pass. */
  discover(): Promise<string[]> {
    if (!this.config.autoProjects) return Promise.resolve([]);
    this.running ??= this.scan()
      .catch((error) => {
        this.logger.warn("project discovery failed", { error });
        return [];
      })
      .finally(() => {
        this.running = null;
      });
    return this.running;
  }

  private async scan(): Promise<string[]> {
    const roots = new Map<string, Root>();
    for (const cwd of [...(await this.cwds())].sort()) {
      if (projectOfPath(this.config, cwd) !== null) continue;
      const root = await this.rootOf(cwd).catch(() => null);
      if (root) roots.set(root.path, root);
    }
    const removed = removedPaths(this.config.dataDir);
    /** Repositories first, so a plain folder that holds some of them is seen as a folder of projects, not one. */
    const ordered = [...roots.values()].sort((a, b) => Number(b.git) - Number(a.git) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    const created: string[] = [];
    for (const root of ordered) {
      if (removed.has(root.path) || projectOfPath(this.config, root.path) !== null) continue;
      if (!root.git && projectLinks(this.config.projectsDir).some((link) => isInside(root.path, link.path))) continue;
      try {
        const project = await this.projects.adopt(root.path);
        created.push(project.id);
        this.logger.info("linked a project from Claude chats", { project: project.id, path: root.path });
      } catch (error) {
        this.logger.warn("could not link a project from Claude chats", { path: root.path, error });
      }
    }
    return created;
  }

  /** Distinct cwds of every account's recently written transcripts. */
  private async cwds(): Promise<Set<string>> {
    const found = new Set<string>();
    const seen = new Set<string>();
    const since = (this.options.now?.() ?? Date.now()) - (this.options.recentMs ?? RECENT_CHAT_MS);
    for (const account of this.config.claudeAccounts) {
      const root = join(account.configDir, "projects");
      for (const name of await readdir(root).catch(() => [])) {
        const dir = join(root, name);
        seen.add(dir);
        for (const cwd of await this.dirCwds(dir, since)) found.add(cwd);
      }
    }
    for (const dir of this.dirs.keys()) {
      if (!seen.has(dir)) this.dirs.delete(dir);
    }
    return found;
  }

  /**
   * Lists a chat dir again only when it changed or still has a transcript without a cwd; known cwds are never re-read.
   * A transcript counts when written since `since`; appending does not touch the dir, so each one is stat'ed per pass.
   */
  private async dirCwds(dir: string, since: number): Promise<string[]> {
    const stats = await stat(dir).catch(() => null);
    if (!stats?.isDirectory()) return [];
    let cached = this.dirs.get(dir);
    const pending = cached ? [...cached.files.values()].some((file) => file.cwd === null) : true;
    if (!cached || cached.mtimeMs !== stats.mtimeMs || pending) {
      const files = new Map<string, TranscriptCwd>();
      for (const name of (await readdir(dir).catch(() => [])).filter((entry) => entry.endsWith(".jsonl"))) {
        const known = cached?.files.get(name);
        if (known?.cwd) {
          files.set(name, known);
          continue;
        }
        const path = join(dir, name);
        const file = await stat(path).catch(() => null);
        if (!file?.isFile()) continue;
        if (known && known.mtimeMs === file.mtimeMs) {
          files.set(name, known);
          continue;
        }
        files.set(name, { mtimeMs: file.mtimeMs, cwd: await transcriptCwd(path).catch(() => null) });
      }
      cached = { mtimeMs: stats.mtimeMs, files };
      this.dirs.set(dir, cached);
    }
    const recent: string[] = [];
    for (const [name, file] of cached.files) {
      if (!file.cwd) continue;
      const mtimeMs = file.mtimeMs >= since ? file.mtimeMs : ((await stat(join(dir, name)).catch(() => null))?.mtimeMs ?? 0);
      if (mtimeMs >= since) recent.push(file.cwd);
    }
    return recent;
  }

  /** The git toplevel around `cwd` (not above the allowed root that holds it), else `cwd`; null when it may not be a project. */
  private async rootOf(cwd: string): Promise<Root | null> {
    const real = await withFolderTimeout(async () => {
      const path = await realpath(cwd);
      return (await stat(path)).isDirectory() ? path : null;
    });
    if (!real || this.excluded(real)) return null;
    const bound = allowedRoots(this.config)
      .filter((root) => isInside(root, real))
      .sort((a, b) => b.length - a.length)[0];
    if (!bound) return null;
    for (let dir = real; isInside(bound, dir); dir = dirname(dir)) {
      if (await withFolderTimeout(() => exists(join(dir, ".git")))) return this.excluded(dir) ? { path: real, git: false } : { path: dir, git: true };
      if (dir === bound) break;
    }
    return { path: real, git: false };
  }

  /** `/`, the allowed roots themselves, Tesseract's own workspace, Claude config dirs and temp dirs (unless the home is in one). */
  private excluded(path: string): boolean {
    const roots = allowedRoots(this.config);
    if (path === "/" || roots.includes(path)) return true;
    const workspace = realpathOrNull(this.config.workspace) ?? this.config.workspace;
    if (isInside(workspace, path) || isInside(path, workspace)) return true;
    const claude = this.config.claudeAccounts.map((account) => realpathOrNull(account.configDir) ?? account.configDir);
    if (claude.some((dir) => isInside(dir, path))) return true;
    const home = roots[0]!;
    const temps = [...TEMP_DIRS, tmpdir()].map((dir) => realpathOrNull(dir) ?? dir).filter((dir) => !isInside(dir, home));
    return temps.some((dir) => isInside(dir, path));
  }
}
