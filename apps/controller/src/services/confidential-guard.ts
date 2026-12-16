import { readFileSync } from "node:fs";
import { basename, join } from "node:path";

/** Tools that would hand claude.ai (Projects, Artifacts, Docs, Drive, …) content: always refused in a confidential project. */
const CLAUDE_AI_TOOL_PREFIX = "mcp__claude_ai_";
const OUTBOUND_TOOLS = new Set(["WebFetch", "WebSearch"]);
const OUTBOUND_COMMAND =
  /\b(git\s+(commit|tag|notes|push|send-email|request-pull)|gh|glab|curl|wget|http|https|xh|scp|rsync|sftp|ssh|nc|ncat|telnet|ftp|(npm|pnpm|yarn|bun)\s+publish|tesseract-controller\s+share)\b/;
const MIN_TERM_LENGTH = 4;
const GIT_TIMEOUT_MS = 3_000;
const LOG_LIMIT = 500;
/** Parts of remotes and authors that identify nobody. */
const GENERIC_TERMS = new Set([
  "github",
  "github.com",
  "gitlab",
  "gitlab.com",
  "bitbucket.org",
  "users.noreply.github.com",
  "noreply@github.com",
  "web-flow",
  "https",
  "http",
  "root",
  "user",
  "localhost",
  "dependabot[bot]",
]);

export const GUARD_MESSAGES = {
  claudeAi: "Blocked: claude.ai connectors (Projects, Artifacts, Docs, Drive and the like) are disabled in this confidential project.",
  leak: (tool: string) =>
    `Blocked: this ${tool} call contains an identifying detail of this confidential project (its real name, an author, a remote or a host). Replace it with REDACTED and try again.`,
} as const;

export type GuardInput = { tool_name?: unknown; tool_input?: unknown; cwd?: unknown };
export type GuardDecision = { allow: true } | { allow: false; reason: string };

function git(cwd: string, args: string[]): string {
  try {
    const result = Bun.spawnSync(["git", ...args], { cwd, stdout: "pipe", stderr: "ignore", timeout: GIT_TIMEOUT_MS });
    return result.success ? result.stdout.toString() : "";
  } catch {
    return "";
  }
}

function packageName(root: string): string | null {
  try {
    const name = (JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { name?: unknown }).name;
    return typeof name === "string" ? name : null;
  } catch {
    return null;
  }
}

/** `git@host:owner/repo.git` or `https://user@host/owner/repo` → the URL itself, its host and each path part. */
export function remoteTerms(url: string): string[] {
  const trimmed = url.trim().replace(/\.git$/, "");
  if (!trimmed) return [];
  const withoutScheme = trimmed.replace(/^[a-z+]+:\/\//i, "").replace(/^[^@/]+@/, "");
  const [host = "", ...path] = withoutScheme.split(/[/:]/);
  return [trimmed, withoutScheme, host, path.join("/"), ...path];
}

/** Every term that would identify the project in `cwd`, lower-cased; `pseudonym` and generic words are left out. */
export function sensitiveTerms(cwd: string, pseudonym: string | null): string[] {
  const root = git(cwd, ["rev-parse", "--show-toplevel"]).trim() || cwd;
  const raw: string[] = [basename(root)];
  const pkg = packageName(root);
  if (pkg) raw.push(pkg, pkg.replace(/^@[^/]+\//, ""), pkg.replace(/^@([^/]+)\/.*$/, "$1"));
  for (const line of git(root, ["config", "--get-regexp", "^remote\\..*\\.url$"]).split("\n")) {
    const url = line.slice(line.indexOf(" ") + 1);
    if (line.includes(" ")) raw.push(...remoteTerms(url));
  }
  raw.push(...git(root, ["log", "-n", String(LOG_LIMIT), "--format=%an%n%ae%n%cn%n%ce"]).split("\n"));
  raw.push(git(root, ["config", "user.name"]), git(root, ["config", "user.email"]));
  const skip = pseudonym?.toLowerCase() ?? null;
  const terms = new Set<string>();
  for (const value of raw) {
    const term = value.trim().toLowerCase();
    if (term.length < MIN_TERM_LENGTH || term === skip || GENERIC_TERMS.has(term)) continue;
    terms.add(term);
  }
  return [...terms];
}

/** The text of a call that leaves this computer, or null when the call stays local. */
function outboundText(tool: string, input: unknown): string | null {
  if (tool === "Bash") {
    const command = typeof input === "object" && input !== null ? (input as { command?: unknown }).command : undefined;
    return typeof command === "string" && OUTBOUND_COMMAND.test(command) ? command : null;
  }
  if (OUTBOUND_TOOLS.has(tool) || tool.startsWith("mcp__")) return JSON.stringify(input ?? null);
  return null;
}

/** Decides a `PreToolUse` call; `paths` (the project's own folders) are not counted as leaks. */
export function guardDecision(input: GuardInput, terms: readonly string[], paths: readonly string[] = []): GuardDecision {
  const tool = typeof input.tool_name === "string" ? input.tool_name : "";
  if (tool.startsWith(CLAUDE_AI_TOOL_PREFIX)) return { allow: false, reason: GUARD_MESSAGES.claudeAi };
  const text = outboundText(tool, input.tool_input);
  if (text === null) return { allow: true };
  let haystack = text;
  for (const path of paths) if (path) haystack = haystack.split(path).join(" ");
  haystack = haystack.toLowerCase();
  return terms.some((term) => haystack.includes(term)) ? { allow: false, reason: GUARD_MESSAGES.leak(tool) } : { allow: true };
}
