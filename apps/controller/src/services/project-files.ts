import type { Dirent, Stats } from "node:fs";
import { lstat, readdir, rm, stat } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import {
  STORAGE_CATEGORIES,
  type ProjectDirectory,
  type ProjectFile,
  type ProjectFileKind,
  type ProjectFileSearch,
  type ProjectStorage,
  type StorageCategory,
} from "@tesseract/protocol";
import { mapLimit } from "../core/concurrency";
import { badRequest, notFound, unavailable } from "../core/errors";
import { run } from "../core/exec";
import type { Logger } from "../core/logger";
import { isInside, realpathOrNull, type ProjectLocation } from "../core/paths";
import { nowIso } from "../core/time";
import { rankFiles } from "./file-search";
import { repositoryEnv, type GitService } from "./git";
import type { ProjectService } from "./projects";

const MAX_DIRECTORY_ENTRIES = 2_000;
const STAT_CONCURRENCY = 32;
const SCAN_MAX_DEPTH = 8;
const SCAN_MAX_DIRS = 20_000;
const DU_TIMEOUT_MS = 120_000;
const GIT_TIMEOUT_MS = 15_000;
const DU_BATCH = 200;
const STORAGE_TTL_MS = 30_000;
const SEARCH_TTL_MS = 10_000;
const SEARCH_MAX_FILES = 50_000;

/** Folder names that hold regenerable data; in a git repo a folder only counts when git ignores it. */
const CATEGORY_DIRS: Record<StorageCategory, ReadonlySet<string>> = {
  dependencies: new Set(["node_modules", "bower_components", ".venv", "venv", "Pods", ".pnpm-store", ".yarn-cache"]),
  builds: new Set(["build", "builds", "dist", "out", "release", "releases", ".output", "target", "DerivedData", ".cxx"]),
  caches: new Set([
    ".gradle",
    ".expo",
    ".next",
    ".nuxt",
    ".svelte-kit",
    ".angular",
    ".turbo",
    ".parcel-cache",
    ".cache",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".dart_tool",
    "coverage",
  ]),
};
/** Outside git nothing says these are generated, so only the unambiguous categories are offered. */
const UNTRACKED_SAFE: ReadonlySet<StorageCategory> = new Set(["dependencies", "caches"]);

/** `repo`: the innermost folder with a `.git` from the project down to the candidate; null without one. */
type Candidate = { category: StorageCategory; path: string; repo: string | null };

const toPosix = (path: string) => path.split(sep).join("/");

function categoryOf(name: string): StorageCategory | null {
  return STORAGE_CATEGORIES.find((category) => CATEGORY_DIRS[category].has(name)) ?? null;
}

function isSkippedFolder(name: string): boolean {
  const category = categoryOf(name);
  return category !== null && UNTRACKED_SAFE.has(category);
}

function kindOf(entry: Dirent | Stats): ProjectFileKind {
  if (entry.isSymbolicLink()) return "symlink";
  if (entry.isDirectory()) return "dir";
  if (entry.isFile()) return "file";
  return "other";
}

/** Browses project folders for the apps and measures (and clears) the regenerable data they hold. */
export class ProjectFileService {
  private readonly storage = new Map<string, { at: number; value: Promise<ProjectStorage> }>();

  private readonly searchable = new Map<string, { at: number; value: Promise<string[]> }>();

  constructor(
    private readonly projects: ProjectService,
    private readonly git: Pick<GitService, "listFiles">,
    private readonly logger: Logger,
  ) {}

  async list(projectId: string, path: string): Promise<ProjectDirectory> {
    const { id, root, real, rel } = this.locate(projectId, path);
    const info = await stat(real);
    if (!info.isDirectory()) throw badRequest(`${rel || "/"} is not a directory`);
    const dirents = await readdir(real, { withFileTypes: true });
    const truncated = dirents.length > MAX_DIRECTORY_ENTRIES;
    const entries = await mapLimit(dirents.slice(0, MAX_DIRECTORY_ENTRIES), STAT_CONCURRENCY, async (dirent): Promise<ProjectFile> => {
      const entryPath = rel ? `${rel}/${dirent.name}` : dirent.name;
      const full = join(real, dirent.name);
      const followed = dirent.isSymbolicLink() && isInside(root, realpathOrNull(full) ?? "");
      const info = await (followed ? stat(full) : lstat(full)).catch(() => null);
      const kind = info ? kindOf(info) : kindOf(dirent);
      return {
        name: dirent.name,
        path: entryPath,
        kind,
        sizeBytes: kind === "file" && info ? info.size : null,
        modifiedAt: info ? info.mtime.toISOString() : null,
      };
    });
    entries.sort((a, b) => Number(b.kind === "dir") - Number(a.kind === "dir") || a.name.localeCompare(b.name));
    return { projectId: id, path: rel, entries, truncated };
  }

  /** Files whose path matches `query`, best first; in a git checkout ignored files are left out. */
  async search(projectId: string, query: string, limit: number): Promise<ProjectFileSearch> {
    const { id, path: root } = this.projects.require(projectId);
    const paths: string[] = [];
    for (const path of rankFiles(await this.searchableFiles(id, root), query)) {
      // git also lists tracked files that were deleted from disk.
      if (await lstat(join(root, path)).catch(() => null)) paths.push(path);
      if (paths.length >= limit) break;
    }
    return { projectId: id, paths };
  }

  /** Resolves `path` to a regular file whose real path stays inside the project. */
  async resolveFile(projectId: string, path: string): Promise<{ file: ProjectFile; path: string }> {
    const { real, rel } = this.locate(projectId, path);
    const info = await stat(real);
    if (!info.isFile()) throw badRequest(`${rel || "/"} is not a regular file`);
    const name = rel.slice(rel.lastIndexOf("/") + 1);
    return { file: { name, path: rel, kind: "file", sizeBytes: info.size, modifiedAt: info.mtime.toISOString() }, path: real };
  }

  measure(projectId: string): Promise<ProjectStorage> {
    const id = this.projects.require(projectId).id;
    const cached = this.storage.get(id);
    if (cached && Date.now() - cached.at < STORAGE_TTL_MS) return cached.value;
    const value = this.scan(id);
    this.storage.set(id, { at: Date.now(), value });
    value.catch(() => this.storage.delete(id));
    return value;
  }

  /** Deletes the folders of `categories` found by a fresh scan; 409 while anything runs in the project. */
  async clear(projectId: string, categories: readonly StorageCategory[] = STORAGE_CATEGORIES): Promise<ProjectStorage> {
    const location = this.projects.require(projectId);
    const { id, path: root } = location;
    this.assertIdle(location);
    this.storage.delete(id);
    const wanted = new Set(categories);
    const targets = (await this.candidates(location)).filter((candidate) => wanted.has(candidate.category));
    let cleared = 0;
    for (const target of targets) {
      const full = join(root, target.path);
      if ((await this.keepGenerated(location, [target])).length === 0) continue;
      this.assertIdle(location);
      const info = await lstat(full).catch(() => null);
      if (!info?.isDirectory() || realpathOrNull(full) !== full) continue;
      await rm(full, { recursive: true, force: true });
      cleared += 1;
    }
    this.logger.info("project storage cleared", { project: id, categories: [...wanted], folders: cleared });
    return this.measure(id);
  }

  private assertIdle(location: ProjectLocation): void {
    for (const project of this.projects.overlapping(location)) this.projects.assertNoActiveWork(project.id);
  }

  private locate(projectId: string, path: string): { id: string; root: string; real: string; rel: string } {
    const { id, path: root } = this.projects.require(projectId);
    const cleaned = path.replace(/^\/+|\/+$/g, "");
    if (cleaned.split("/").some((part) => part === "..")) throw notFound(`${path} not found`);
    const real = realpathOrNull(join(root, cleaned));
    if (!real || !isInside(root, real)) throw notFound(`${path || "/"} not found`);
    return { id, root, real, rel: toPosix(relative(root, real)) };
  }

  private searchableFiles(id: string, root: string): Promise<string[]> {
    const cached = this.searchable.get(id);
    if (cached && Date.now() - cached.at < SEARCH_TTL_MS) return cached.value;
    const value = this.git.listFiles(root, GIT_TIMEOUT_MS).then((files) => (files?.length ? files : this.walkFiles(root)));
    this.searchable.set(id, { at: Date.now(), value });
    value.catch(() => this.searchable.delete(id));
    return value;
  }

  private async walkFiles(root: string): Promise<string[]> {
    const files: string[] = [];
    const folders = [""];
    for (let index = 0; index < folders.length && index < SCAN_MAX_DIRS && files.length < SEARCH_MAX_FILES; index += 1) {
      const rel = folders[index]!;
      for (const entry of await readdir(join(root, rel), { withFileTypes: true }).catch(() => [])) {
        const path = rel ? `${rel}/${entry.name}` : entry.name;
        if (entry.isFile()) files.push(path);
        else if (entry.isDirectory() && entry.name !== ".git" && !isSkippedFolder(entry.name)) folders.push(path);
      }
    }
    return files;
  }

  private async scan(id: string): Promise<ProjectStorage> {
    const location = this.projects.require(id);
    const root = location.path;
    const candidates = await this.candidates(location);
    const [totalBytes, sizes] = await Promise.all([this.diskUsage(root), this.diskUsages(root, candidates.map((candidate) => candidate.path))]);
    const entries = STORAGE_CATEGORIES.map((category) => {
      const own = candidates.filter((candidate) => candidate.category === category);
      return {
        category,
        sizeBytes: own.reduce((sum, candidate) => sum + (sizes.get(candidate.path) ?? 0), 0),
        paths: own.map((candidate) => candidate.path),
      };
    });
    const regenerable = entries.reduce((sum, entry) => sum + entry.sizeBytes, 0);
    return { projectId: id, totalBytes, sourceBytes: Math.max(0, totalBytes - regenerable), entries, measuredAt: nowIso() };
  }

  private async candidates(location: ProjectLocation): Promise<Candidate[]> {
    const root = location.path;
    const found: Candidate[] = [];
    const queue: { dir: string; depth: number; repo: string | null }[] = [{ dir: root, depth: 0, repo: null }];
    let visited = 0;
    while (queue.length > 0 && visited < SCAN_MAX_DIRS) {
      const { dir, depth, repo: outer } = queue.shift()!;
      visited += 1;
      const entries = await readdir(dir, { withFileTypes: true }).catch(() => [] as Dirent[]);
      const repo = entries.some((entry) => entry.name === ".git") ? dir : outer;
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name === ".git") continue;
        const full = join(dir, entry.name);
        const category = categoryOf(entry.name);
        if (category) found.push({ category, path: toPosix(relative(root, full)), repo });
        else if (depth < SCAN_MAX_DEPTH) queue.push({ dir: full, depth: depth + 1, repo });
      }
    }
    return this.keepGenerated(location, found);
  }

  /**
   * Drops folders holding a repository, tracked files or another linked project. In a git repo only ignored folders are
   * generated; elsewhere only dependency and cache folders are trusted. Repositories around the project don't count.
   */
  private async keepGenerated(location: ProjectLocation, candidates: Candidate[]): Promise<Candidate[]> {
    const root = location.path;
    const linked = this.projects.overlapping(location).map((project) => project.path).filter((path) => path !== root);
    const unlinked = candidates.filter((candidate) => !linked.some((path) => isInside(join(root, candidate.path), path)));
    const withoutRepos = await this.withoutRepositories(root, unlinked);
    const repos = new Set(withoutRepos.map((candidate) => candidate.repo));
    const kept = new Set<Candidate>();
    for (const repo of repos) {
      const own = withoutRepos.filter((candidate) => candidate.repo === repo);
      const generated = repo === null ? own.filter((candidate) => UNTRACKED_SAFE.has(candidate.category)) : await this.ignoredOnly(root, repo, own);
      for (const candidate of generated) kept.add(candidate);
    }
    return candidates.filter((candidate) => kept.has(candidate));
  }

  private async withoutRepositories(root: string, candidates: Candidate[]): Promise<Candidate[]> {
    const kept: Candidate[] = [];
    for (let index = 0; index < candidates.length; index += DU_BATCH) {
      const batch = candidates.slice(index, index + DU_BATCH);
      const result = await run(["find", "-P", ...batch.map((candidate) => `./${candidate.path}`), "-name", ".git", "-print0"], { cwd: root, timeoutMs: DU_TIMEOUT_MS });
      if (!result.ok) continue;
      const hits = result.stdout.split("\0").filter(Boolean);
      kept.push(...batch.filter((candidate) => !hits.some((hit) => hit.startsWith(`./${candidate.path}/`))));
    }
    return kept;
  }

  private async ignoredOnly(root: string, repo: string, candidates: Candidate[]): Promise<Candidate[]> {
    const paths = new Map(candidates.map((candidate) => [toPosix(relative(repo, join(root, candidate.path))), candidate]));
    const options = { timeoutMs: GIT_TIMEOUT_MS, env: repositoryEnv(dirname(repo)) };
    const ignored = await run(["git", "-C", repo, "check-ignore", "--stdin", "-z"], { ...options, stdin: [...paths.keys()].map((path) => `${path}/`).join("\0") });
    if (!ignored.ok && ignored.code !== 1) {
      this.logger.debug("git check-ignore failed", { repo, stderr: ignored.stderr.slice(0, 200) });
      return [];
    }
    const names = ignored.stdout.split("\0").filter(Boolean).map((path) => path.replace(/\/$/, ""));
    if (names.length === 0) return [];
    const tracked = await run(["git", "--literal-pathspecs", "-C", repo, "ls-files", "-z", "--", ...names], options);
    if (!tracked.ok) return [];
    const files = tracked.stdout.split("\0").filter(Boolean);
    return names.filter((name) => !files.some((file) => file.startsWith(`${name}/`))).flatMap((name) => paths.get(name) ?? []);
  }

  private async diskUsages(root: string, paths: string[]): Promise<Map<string, number>> {
    const sizes = new Map<string, number>();
    for (let index = 0; index < paths.length; index += DU_BATCH) {
      const batch = paths.slice(index, index + DU_BATCH);
      const result = await run(["du", "-sk", "--", ...batch], { cwd: root, timeoutMs: DU_TIMEOUT_MS });
      for (const line of result.stdout.split("\n")) {
        const match = /^(\d+)\t(.+)$/.exec(line);
        if (match) sizes.set(match[2]!, Number(match[1]) * 1024);
      }
    }
    return sizes;
  }

  private async diskUsage(path: string): Promise<number> {
    const result = await run(["du", "-sk", "--", path], { timeoutMs: DU_TIMEOUT_MS });
    const kib = Number(/^(\d+)/.exec(result.stdout)?.[1]);
    if (!Number.isFinite(kib)) throw unavailable(`Couldn't measure the project: ${result.error ?? result.stderr.trim().slice(0, 200)}`);
    return kib * 1024;
  }
}
