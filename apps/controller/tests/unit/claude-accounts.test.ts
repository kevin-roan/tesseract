import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { loadConfig } from "../../src/config";
import { openDatabase } from "../../src/db/database";
import { Repositories } from "../../src/db/repositories";
import { ClaudeAccountService, DEFAULT_ACCOUNT_SETTING } from "../../src/services/claude-accounts";
import { makeTempDir, removeTempDirs } from "../helpers";

const TS = "2026-01-01T00:00:00.000Z";

function setup() {
  const home = makeTempDir("accounts-home");
  mkdirSync(join(home, ".claude-work"), { recursive: true });
  const config = loadConfig({ HOME: home, TESSERACT_WORKSPACE: makeTempDir("accounts-ws"), TESSERACT_CLAUDE_ACCOUNTS: "work", CLAUDE_CONFIG_DIR: join(home, ".claude") });
  const repos = new Repositories(openDatabase(":memory:"));
  return { repos, accounts: new ClaudeAccountService(config, repos) };
}

afterEach(() => removeTempDirs());

describe("a project pinned to an account that is no longer configured", () => {
  test("runs with the default account and forgets the stale pick", () => {
    const { repos, accounts } = setup();
    repos.setProjectClaudeAccount("app", "claude-xeno", TS);
    expect(accounts.resolve("app").id).toBe("claude");
    expect(repos.projectClaudeAccount("app")).toBeNull();
    expect(accounts.projectAccountId("app")).toBeNull();
  });

  test("falls back to the configured default, not the primary", () => {
    const { repos, accounts } = setup();
    repos.saveSetting(DEFAULT_ACCOUNT_SETTING, "claude-work", TS);
    repos.setProjectClaudeAccount("app", "claude-xeno", TS);
    expect(accounts.selectedId("app")).toBe("claude-work");
    expect(accounts.resolve("app", "sess-1").id).toBe("claude-work");
    expect(repos.projectClaudeAccount("app")).toBeNull();
  });

  test("keeps a pick that is still configured", () => {
    const { repos, accounts } = setup();
    repos.setProjectClaudeAccount("app", "claude-work", TS);
    expect(accounts.projectAccountId("app")).toBe("claude-work");
    expect(accounts.resolve("app").id).toBe("claude-work");
    expect(repos.projectClaudeAccount("app")).toBe("claude-work");
  });

  test("a stale default falls back to the primary", () => {
    const { repos, accounts } = setup();
    repos.saveSetting(DEFAULT_ACCOUNT_SETTING, "claude-xeno", TS);
    expect(accounts.resolve(null).id).toBe("claude");
  });
});
