import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { workspaceAccounts } from "../host-workspace/accounts";
import { discoverClaudeAccounts, isAutoAccounts } from "./claude-accounts";
import { resolveClaudeAccounts } from "./stack";

const homes: string[] = [];

function home(dirs: Record<string, { refresh?: boolean; account?: boolean }>): string {
  const root = mkdtempSync(join(tmpdir(), "claude-accounts-"));
  homes.push(root);
  for (const [name, { refresh = true, account = true }] of Object.entries(dirs)) {
    const dir = join(root, name);
    mkdirSync(dir);
    writeFileSync(join(dir, ".credentials.json"), JSON.stringify({ claudeAiOauth: { accessToken: "a", ...(refresh ? { refreshToken: "r" } : {}) } }));
    if (account) writeFileSync(join(dir, ".claude.json"), JSON.stringify({ oauthAccount: { accountUuid: "u" } }));
  }
  return root;
}

afterEach(() => {
  for (const root of homes.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("Claude account discovery", () => {
  it("finds the signed-in ~/.claude-<name> dirs only", () => {
    const root = home({
      ".claude-northwind": {},
      ".claude-work": { refresh: false },
      ".claude-old": { account: false },
      ".claude-Bad Name": {},
      ".claude": {},
    });
    expect(discoverClaudeAccounts(root)).toEqual([{ name: "northwind", path: join(root, ".claude-northwind") }]);
    expect(discoverClaudeAccounts(join(root, "missing"))).toEqual([]);
  });

  it("discovers when the setting is empty or auto, and keeps an explicit list", () => {
    const root = home({ ".claude-northwind": {}, ".claude-personal": {} });
    expect(isAutoAccounts(undefined)).toBe(true);
    expect(isAutoAccounts(" Auto ")).toBe(true);
    expect(resolveClaudeAccounts("", root).map(({ name }) => name)).toEqual(["northwind", "personal"]);
    expect(resolveClaudeAccounts("work", root)).toEqual([{ name: "work", path: `${root}/.claude-work` }]);
    // The host workspace controller finds them itself (again on each request), so new logins need no restart.
    expect(workspaceAccounts("auto", root)).toBe("auto");
    expect(workspaceAccounts("northwind", root)).toBe(`northwind=${join(root, ".claude-northwind")}`);
  });
});
