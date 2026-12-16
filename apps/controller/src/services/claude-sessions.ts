import { closeSync, openSync, readdirSync, readSync, realpathSync, statSync } from "node:fs";
import { join } from "node:path";
import { unavailable } from "../core/errors";
import { projectOfPath } from "../core/project-links";

/** How much of a transcript is read looking for its working directory; the first user line carries it. */
const HEAD_BYTES = 256 * 1024;

/** Claude Code's folder under `<config>/projects/` for a working directory; `--resume` only looks in this one. */
export function claudeProjectDirName(cwd: string): string {
  return cwd.replace(/[^a-zA-Z0-9]/g, "-");
}

export type SessionLocation = {
  /** The `<config>/projects/` folder the transcript is in. */
  dirName: string;
  /** The working directory the chat ran in, from the transcript; null when it does not say. */
  cwd: string | null;
};

/** Where `<configDir>/projects/<dir>/<sessionId>.jsonl` lives across `configDirs`, or null when no account has it. */
export function locateSession(configDirs: readonly string[], sessionId: string): SessionLocation | null {
  const file = `${sessionId}.jsonl`;
  for (const configDir of configDirs) {
    const projects = join(configDir, "projects");
    let dirs: string[];
    try {
      dirs = readdirSync(projects);
    } catch {
      continue;
    }
    for (const dirName of dirs) {
      const path = join(projects, dirName, file);
      if (!isFile(path)) continue;
      return { dirName, cwd: transcriptCwd(path) };
    }
  }
  return null;
}

/**
 * The directory a resumed run has to start in for Claude Code to find the session: `cwd` when the
 * transcript is filed under it, else the chat's own working directory. Null means keep `cwd`.
 */
export function resumeCwd(location: SessionLocation, cwd: string): string | null {
  if (location.dirName === claudeProjectDirName(cwd) || location.dirName === claudeProjectDirName(realpathOr(cwd))) return null;
  if (location.cwd === null || location.cwd === cwd) return null;
  return location.cwd;
}

export type ResumeRoots = { claudeAccounts: readonly { configDir: string }[]; projectsDir: string; runtime: string };

/**
 * Claude Code only finds a session to resume under the directory it was started in. A chat begun in a
 * terminal or on the desktop can live elsewhere than the project the client named, so it continues there.
 */
export function resumeLocation(
  config: ResumeRoots,
  sessionId: string,
  cwd: string,
  projectId: string | null,
): { cwd: string; projectId: string | null } {
  const location = locateSession(
    config.claudeAccounts.map((account) => account.configDir),
    sessionId,
  );
  if (!location) return { cwd, projectId };
  const target = resumeCwd(location, cwd);
  if (target === null) return { cwd, projectId };
  if (!isDirectory(target)) {
    throw unavailable(`This chat was started in ${target}, which is not on this ${config.runtime === "host" ? "computer" : "sandbox"}. Continue it where it began.`);
  }
  return { cwd: target, projectId: projectOfPath(config, target) };
}

export function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function realpathOr(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

function transcriptCwd(path: string): string | null {
  let fd: number;
  try {
    fd = openSync(path, "r");
  } catch {
    return null;
  }
  try {
    const buffer = Buffer.alloc(HEAD_BYTES);
    const read = readSync(fd, buffer, 0, HEAD_BYTES, 0);
    for (const line of buffer.subarray(0, read).toString("utf8").split("\n")) {
      if (!line.includes('"cwd"')) continue;
      try {
        const entry: unknown = JSON.parse(line);
        if (typeof entry === "object" && entry !== null && "cwd" in entry && typeof entry.cwd === "string" && entry.cwd) return entry.cwd;
      } catch {
        // A line cut at the end of the read window, or not JSON.
      }
    }
    return null;
  } finally {
    closeSync(fd);
  }
}
