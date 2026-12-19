import { rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { GitCommit, GitDetails, GitDiff, GitFileStatus, GitSummary, ProjectGitAction } from "@tesseract/protocol";
import { conflict } from "../core/errors";
import { childEnv, run, type Env } from "../core/exec";
import { toUtcIso } from "../core/time";

const FIELD = "\x1f";
const RECORD = "\x1e";
const LOG_LIMIT = 20;
const NEUTRAL_CONFIG = ["-c", "core.fsmonitor=false", "-c", "log.showSignature=false"];
const FILTER_KEY = /^filter\.(.+)\.(?:clean|smudge|process)$/;

/** Driver names of `filter.<name>.{clean,smudge,process}` from `git config -z --name-only`. */
export function filterDrivers(output: string): string[] {
  const names = new Set<string>();
  for (const key of output.split("\0")) {
    const name = FILTER_KEY.exec(key)?.[1];
    if (name) names.add(name);
  }
  return [...names];
}

/**
 * Repository config and attributes are untrusted (an unpacked archive brings its own
 * .git): status re-hashes stat-dirty files through filter drivers and honours
 * core.fsmonitor, log runs gpg.program for log.showSignature. Command-line -c wins over them.
 */
export function neutralConfig(drivers: string[]): string[] {
  const filters = drivers.flatMap((name) =>
    ["clean=", "smudge=", "process=", "required=false"].flatMap((setting) => ["-c", `filter.${name}.${setting}`]),
  );
  return [...NEUTRAL_CONFIG, ...filters];
}

type StatusInfo = { branch: string | null; ahead: number; behind: number; files: GitFileStatus[] };

function statusChar(value: string | undefined): string {
  return !value || value === "." ? " " : value;
}

/** Parses `git status --porcelain=v2 --branch -z`. */
export function parseStatus(output: string): StatusInfo {
  const info: StatusInfo = { branch: null, ahead: 0, behind: 0, files: [] };
  const tokens = output.split("\0");
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token) continue;
    if (token.startsWith("# branch.head ")) {
      const head = token.slice("# branch.head ".length);
      info.branch = head === "(detached)" ? null : head;
    } else if (token.startsWith("# branch.ab ")) {
      const match = /\+(\d+) -(\d+)/.exec(token);
      info.ahead = Number(match?.[1] ?? 0);
      info.behind = Number(match?.[2] ?? 0);
    } else if (token.startsWith("1 ") || token.startsWith("2 ") || token.startsWith("u ")) {
      const parts = token.split(" ");
      const pathStart = token.startsWith("1 ") ? 8 : token.startsWith("2 ") ? 9 : 10;
      const xy = parts[1] ?? "..";
      info.files.push({ path: parts.slice(pathStart).join(" "), index: statusChar(xy[0]), worktree: statusChar(xy[1]) });
      if (token.startsWith("2 ")) i += 1;
    } else if (token.startsWith("? ")) {
      info.files.push({ path: token.slice(2), index: "?", worktree: "?" });
    }
  }
  return info;
}

const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
/** No colour, no external diff or textconv drivers (the repository config is untrusted). */
const DIFF_FLAGS = ["--no-color", "--no-ext-diff", "--no-textconv", "--find-renames", "--unified=3"];
const DIFF_LIMIT = 2 * 1024 * 1024;
const DIFF_UNTRACKED_LIMIT = 100;
const DIFF_TIMEOUT_MS = 15_000;
const GIT_ACTION_TIMEOUT_MS = 300_000;
const GIT_ACTION_STEPS: Record<ProjectGitAction, (message: string) => string[][]> = {
  pull: () => [["pull", "--ff-only"]],
  push: () => [["push"]],
  commit: (message) => [["add", "--all"], ["commit", "-m", message]],
};
/** Only what lies in the project, for a work tree that starts above it. */
const PROJECT_SCOPE = ["--", "."];
const REPOSITORY_ENV = ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY", "GIT_PREFIX"] as const;

/** Child env in which git finds no repository above `ceiling`, nor one named by the daemon's own env. */
export function repositoryEnv(ceiling: string): Env {
  const env = childEnv();
  for (const name of REPOSITORY_ENV) delete env[name];
  return { ...env, GIT_CEILING_DIRECTORIES: ceiling };
}

export class GitService {
  constructor(
    /** Null: each project's parent folder (the host runtime, whose projects lie anywhere). */
    private readonly ceilingDir: string | null,
    private readonly timeoutMs = 3_000,
  ) {}

  private ceilingOf(dir: string): string {
    return this.ceilingDir ?? dirname(dir);
  }

  private async nested(dir: string): Promise<boolean> {
    const result = await this.git(dir, ["rev-parse", "--show-prefix"]);
    return result.ok && result.stdout.trim() !== "";
  }

  private git(dir: string, args: string[], config: string[] = NEUTRAL_CONFIG, timeoutMs = this.timeoutMs, extraEnv: Env = {}) {
    return run(["git", ...config, "-C", dir, ...args], {
      timeoutMs,
      env: {
        ...repositoryEnv(this.ceilingOf(dir)),
        ...extraEnv,
        GIT_OPTIONAL_LOCKS: "0",
        GIT_TERMINAL_PROMPT: "0",
        LC_ALL: "C",
      },
    });
  }

  /** Runs a write action with the user's own git config (credentials, signing); throws git's output on failure. */
  async act(dir: string, action: ProjectGitAction, message = ""): Promise<string> {
    const outputs: string[] = [];
    const scope = action === "commit" && (await this.nested(dir)) ? PROJECT_SCOPE : [];
    for (const step of GIT_ACTION_STEPS[action](message)) {
      const args = [...step, ...scope];
      const result = await run(["git", "-C", dir, ...args], {
        timeoutMs: GIT_ACTION_TIMEOUT_MS,
        env: { ...repositoryEnv(this.ceilingOf(dir)), GIT_TERMINAL_PROMPT: "0", GIT_MERGE_AUTOEDIT: "no" },
      });
      const output = `${result.stdout}\n${result.stderr}`.trim();
      if (!result.ok) throw conflict(result.timedOut ? `git ${args[0]} timed out` : output || result.error || `git ${args[0]} failed`);
      outputs.push(output);
    }
    return outputs.filter(Boolean).join("\n");
  }

  private async safeConfig(dir: string): Promise<string[]> {
    const result = await this.git(dir, ["config", "-z", "--name-only", "--get-regexp", "^filter\\."]);
    return neutralConfig(result.ok ? filterDrivers(result.stdout) : []);
  }

  private async status(dir: string, config: string[]): Promise<StatusInfo | null> {
    const result = await this.git(dir, ["status", "--porcelain=v2", "--branch", "-z", ...PROJECT_SCOPE], config);
    return result.ok ? parseStatus(result.stdout) : null;
  }

  private async log(dir: string, limit: number, config: string[]): Promise<GitCommit[]> {
    const format = ["%H", "%s", "%an", "%cI"].join("%x1f") + "%x1e";
    const result = await this.git(dir, ["log", `-n${limit}`, `--format=${format}`], config);
    if (!result.ok) return [];
    return result.stdout
      .split(RECORD)
      .map((record) => record.replace(/^\n/, ""))
      .filter(Boolean)
      .map((record) => {
        const [sha = "", subject = "", author = "", date = ""] = record.split(FIELD);
        return { sha, subject, author, date: toUtcIso(date) ?? new Date(0).toISOString() };
      })
      .filter((commit) => commit.sha.length > 0);
  }

  /** Tracked and untracked, not ignored files (`ls-files -co --exclude-standard`), or `null` when `dir` is not a git checkout. */
  async listFiles(dir: string, timeoutMs = 60_000): Promise<string[] | null> {
    const result = await this.git(dir, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], NEUTRAL_CONFIG, timeoutMs);
    if (!result.ok) return null;
    return [...new Set(result.stdout.split("\0").filter(Boolean))];
  }

  /** `<symbolic ref>@<commit sha>` (either side empty when detached or unborn), or `null` when `dir` is not a git checkout. */
  async head(dir: string): Promise<string | null> {
    const repo = await this.git(dir, ["rev-parse", "--git-dir"]);
    if (!repo.ok) return null;
    const [ref, sha] = await Promise.all([
      this.git(dir, ["symbolic-ref", "-q", "HEAD"]),
      this.git(dir, ["rev-parse", "-q", "--verify", "HEAD^{commit}"]),
    ]);
    return `${ref.ok ? ref.stdout.trim() : ""}@${sha.ok ? sha.stdout.trim() : ""}`;
  }

  /** Every uncommitted change as one unified patch (tracked against HEAD, untracked as new files), or `null` when `dir` is not a git checkout. */
  async diff(dir: string): Promise<GitDiff | null> {
    const config = await this.safeConfig(dir);
    const head = await this.git(dir, ["rev-parse", "-q", "--verify", "HEAD^{commit}"], config);
    const base = head.ok ? "HEAD" : EMPTY_TREE;
    const tracked = await this.git(dir, ["diff", ...DIFF_FLAGS, base, ...PROJECT_SCOPE], config, DIFF_TIMEOUT_MS);
    if (!tracked.ok) return null;
    const others = await this.git(dir, ["ls-files", "-z", "--others", "--exclude-standard", ...PROJECT_SCOPE], config);
    const names = others.ok ? others.stdout.split("\0").filter(Boolean) : [];
    const parts = [tracked.stdout];
    let size = tracked.stdout.length;
    let truncated = size > DIFF_LIMIT || names.length > DIFF_UNTRACKED_LIMIT;
    for (const name of names.slice(0, DIFF_UNTRACKED_LIMIT)) {
      if (size > DIFF_LIMIT) break;
      // `--no-index` exits 1 when the files differ, so only the output counts.
      const file = await this.git(dir, ["diff", "--no-index", ...DIFF_FLAGS, "--", "/dev/null", name], config, DIFF_TIMEOUT_MS);
      parts.push(file.stdout);
      size += file.stdout.length;
    }
    let patch = parts.join("");
    if (patch.length > DIFF_LIMIT) {
      patch = patch.slice(0, DIFF_LIMIT);
      truncated = true;
    }
    return { patch, truncated };
  }

  /**
   * Records the project's files as they are now (tracked and untracked, not ignored) as a tree kept alive by
   * `ref`, using a throwaway index so the user's staging area is untouched. `null` when `dir` is not a git checkout.
   */
  async snapshot(dir: string, ref: string): Promise<boolean> {
    const tree = await this.workTree(dir);
    if (!tree) return false;
    return (await this.git(dir, ["update-ref", ref, tree])).ok;
  }

  /** Whether `ref` (see `snapshot`) exists. */
  async hasSnapshot(dir: string, ref: string): Promise<boolean> {
    return (await this.git(dir, ["rev-parse", "-q", "--verify", ref])).ok;
  }

  /** What changed in the project since `snapshot(dir, ref)`, as one unified patch; `null` when there is no such snapshot. */
  async diffSince(dir: string, ref: string): Promise<GitDiff | null> {
    if (!(await this.hasSnapshot(dir, ref))) return null;
    const now = await this.workTree(dir);
    if (!now) return null;
    const config = await this.safeConfig(dir);
    const result = await this.git(dir, ["diff", ...DIFF_FLAGS, ref, now, ...PROJECT_SCOPE], config, DIFF_TIMEOUT_MS);
    if (!result.ok) return null;
    const truncated = result.stdout.length > DIFF_LIMIT;
    return { patch: truncated ? result.stdout.slice(0, DIFF_LIMIT) : result.stdout, truncated };
  }

  /** Tree id of the project's current files, via a temporary index. */
  private async workTree(dir: string): Promise<string | null> {
    const config = await this.safeConfig(dir);
    const gitDir = await this.git(dir, ["rev-parse", "--absolute-git-dir"]);
    if (!gitDir.ok) return null;
    const index = join(gitDir.stdout.trim(), `tesseract-index-${process.pid}-${Math.random().toString(36).slice(2)}`);
    const env = { GIT_INDEX_FILE: index };
    try {
      const added = await this.git(dir, ["add", "--all", ...PROJECT_SCOPE], config, DIFF_TIMEOUT_MS * 4, env);
      if (!added.ok) return null;
      const written = await this.git(dir, ["write-tree"], config, DIFF_TIMEOUT_MS, env);
      return written.ok ? written.stdout.trim() : null;
    } finally {
      await rm(index, { force: true });
    }
  }

  async summary(dir: string): Promise<GitSummary | null> {
    const config = await this.safeConfig(dir);
    const [status, log] = await Promise.all([this.status(dir, config), this.log(dir, 1, config)]);
    if (!status) return null;
    const last = log[0];
    return {
      branch: status.branch,
      dirty: status.files.length > 0,
      ahead: status.ahead,
      behind: status.behind,
      lastCommit: last ? { sha: last.sha, subject: last.subject, date: last.date } : null,
    };
  }

  async details(dir: string): Promise<GitDetails | null> {
    const config = await this.safeConfig(dir);
    const [status, log] = await Promise.all([this.status(dir, config), this.log(dir, LOG_LIMIT, config)]);
    if (!status) return null;
    return { branch: status.branch, ahead: status.ahead, behind: status.behind, files: status.files, log };
  }
}
