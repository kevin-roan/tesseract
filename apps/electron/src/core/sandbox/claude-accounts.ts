import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PATTERNS } from "./constants";

export type ClaudeAccount = { name: string; path: string };

const ACCOUNT_DIR_PREFIX = ".claude-";
const AUTO = "auto";

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

/** A Claude Code config dir that is signed in: a refreshable claude.ai login and the account it belongs to. */
export function isSignedIn(dir: string): boolean {
  const oauth = record(record(readJson(join(dir, ".credentials.json")))?.claudeAiOauth);
  const account = record(record(readJson(join(dir, ".claude.json")))?.oauthAccount);
  return typeof oauth?.refreshToken === "string" && oauth.refreshToken.length > 0 && account !== null;
}

/** Every signed-in `~/.claude-<name>` (the `CLAUDE_CONFIG_DIR` of `claude-<name>` style aliases), sorted by name. */
export function discoverClaudeAccounts(home: string, signedIn: (dir: string) => boolean = isSignedIn): ClaudeAccount[] {
  let entries: string[];
  try {
    entries = readdirSync(home, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name.startsWith(ACCOUNT_DIR_PREFIX))
      .map((entry) => entry.name);
  } catch {
    return [];
  }
  return entries
    .map((entry) => ({ name: entry.slice(ACCOUNT_DIR_PREFIX.length), path: join(home, entry) }))
    .filter((account) => PATTERNS.claudeAccount.test(account.name) && signedIn(account.path))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** `TESSERACT_HOST_CLAUDE_ACCOUNTS` empty or `auto`: the signed-in accounts found in the home. */
export const isAutoAccounts = (raw: string | undefined): boolean => {
  const value = (raw ?? "").trim().toLowerCase();
  return value === "" || value === AUTO;
};
