import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CLAUDE_ACCOUNT_NAME_PATTERN } from "@tesseract/protocol";

const ACCOUNT_DIR_PREFIX = ".claude-";

function readJson(path: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(readFileSync(path, "utf8"));
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** A Claude Code config dir with a refreshable claude.ai login and the account it belongs to. */
export function isSignedIn(dir: string): boolean {
  const oauth = readJson(join(dir, ".credentials.json"))?.claudeAiOauth as Record<string, unknown> | undefined;
  const account = readJson(join(dir, ".claude.json"))?.oauthAccount;
  return typeof oauth?.refreshToken === "string" && oauth.refreshToken.length > 0 && typeof account === "object" && account !== null;
}

/** The names of the signed-in `~/.claude-<name>` dirs, sorted. */
export function discoverClaudeAccountNames(home: string, signedIn: (dir: string) => boolean = isSignedIn): string[] {
  try {
    return readdirSync(home, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name.startsWith(ACCOUNT_DIR_PREFIX))
      .map((entry) => entry.name.slice(ACCOUNT_DIR_PREFIX.length))
      .filter((name) => CLAUDE_ACCOUNT_NAME_PATTERN.test(name) && signedIn(join(home, `${ACCOUNT_DIR_PREFIX}${name}`)))
      .sort();
  } catch {
    return [];
  }
}
