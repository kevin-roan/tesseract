import { existsSync, statSync } from "node:fs";
import { isAutoAccounts } from "../sandbox/claude-accounts";
import { resolveClaudeAccounts } from "../sandbox/stack";

const PRIMARY_ACCOUNT_ID = "claude";

/** The controller finds the signed-in `~/.claude-<name>` dirs itself, again on every request. */
export const AUTO_ACCOUNTS = "auto";

const isDirectory = (path: string): boolean => existsSync(path) && statSync(path).isDirectory();

/**
 * `TESSERACT_CLAUDE_ACCOUNTS` for the host workspace controller: `auto` when `TESSERACT_HOST_CLAUDE_ACCOUNTS` is empty
 * or `auto` (the controller keeps finding the signed-in ones, so new logins appear without a restart), else the listed
 * accounts as `name=/abs/path`, skipping missing dirs and invalid entries.
 */
export function workspaceAccounts(raw: string | undefined, home: string, exists: (path: string) => boolean = isDirectory): string {
  if (isAutoAccounts(raw)) return AUTO_ACCOUNTS;
  try {
    return resolveClaudeAccounts(raw, home)
      .filter((account) => exists(account.path))
      .map((account) => `${account.name}=${account.path}`)
      .join(",");
  } catch {
    return "";
  }
}

/** Account ids the controller derives from that value: `claude` plus `claude-<name>` each; null for `auto` (they change). */
export function workspaceAccountIds(accounts: string): string[] | null {
  if (accounts === AUTO_ACCOUNTS) return null;
  const names = accounts
    .split(",")
    .filter(Boolean)
    .map((entry) => entry.split("=")[0] ?? entry);
  return [PRIMARY_ACCOUNT_ID, ...names.map((name) => `${PRIMARY_ACCOUNT_ID}-${name}`)];
}
