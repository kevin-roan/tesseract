import { afterAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { loadConfig } from "../src/config";
import { discoverClaudeAccountNames } from "../src/host/claude-accounts";
import { localSandboxEnvFile, readLocalSandboxId } from "../src/host/local-sandbox";
import { makeTempDir, removeTempDirs, writeFiles } from "./helpers";

afterAll(() => removeTempDirs());

describe("local sandbox", () => {
  test("finds the desktop app's sandbox stack env file per platform", () => {
    expect(localSandboxEnvFile({}, "/home/me", "linux")).toBe("/home/me/.config/Tesseract/sandbox/.env");
    expect(localSandboxEnvFile({ XDG_CONFIG_HOME: "/cfg" }, "/home/me", "linux")).toBe("/cfg/Tesseract/sandbox/.env");
    expect(localSandboxEnvFile({}, "/Users/me", "darwin")).toBe("/Users/me/Library/Application Support/Tesseract/sandbox/.env");
    expect(localSandboxEnvFile({ TESSERACT_USER_DATA: "/data" }, "/home/me", "linux")).toBe("/data/sandbox/.env");
    expect(localSandboxEnvFile({ TESSERACT_LOCAL_SANDBOX_ENV_FILE: "/x/.env" }, "/home/me", "linux")).toBe("/x/.env");
  });

  test("reads the sandbox id from the stack's hostname", () => {
    const dir = makeTempDir("stack");
    writeFiles(dir, { named: 'TS_AUTHKEY=k\nTESSERACT_HOSTNAME="my-sandbox"\n', unnamed: "TESSERACT_MODE=local\n" });
    expect(readLocalSandboxId(join(dir, "named"))).toBe("my-sandbox");
    expect(readLocalSandboxId(join(dir, "unnamed"))).toBe("tesseract-sandbox");
    expect(readLocalSandboxId(join(dir, "missing"))).toBeUndefined();
    expect(readLocalSandboxId(null)).toBeUndefined();
  });

  test("only the host runtime looks for a local sandbox", () => {
    const home = makeTempDir("home");
    expect(loadConfig({ HOME: home, TESSERACT_WORKSPACE: join(home, "ws"), TESSERACT_TOKEN: "t" }).localSandboxEnvFile).toBeNull();
    expect(
      loadConfig({ HOME: home, TESSERACT_WORKSPACE: join(home, "ws"), TESSERACT_TOKEN: "t", TESSERACT_RUNTIME: "host", XDG_CONFIG_HOME: join(home, "cfg") })
        .localSandboxEnvFile,
    ).toBe(join(home, "cfg", "Tesseract", "sandbox", ".env"));
  });
});

describe("Claude accounts on the host runtime", () => {
  const signIn = (dir: string, refresh = true) =>
    writeFiles(dir, {
      ".credentials.json": JSON.stringify({ claudeAiOauth: { accessToken: "a", ...(refresh ? { refreshToken: "r" } : {}) } }),
      ".claude.json": JSON.stringify({ oauthAccount: { accountUuid: "u" } }),
    });

  test("uses every signed-in ~/.claude-<name> when none are listed", () => {
    const home = makeTempDir("home");
    signIn(join(home, ".claude-streaxfit"));
    signIn(join(home, ".claude-work"), false);
    expect(discoverClaudeAccountNames(home)).toEqual(["streaxfit"]);
    const base = { HOME: home, TESSERACT_WORKSPACE: join(home, "ws"), TESSERACT_TOKEN: "t" };
    expect(loadConfig({ ...base, TESSERACT_RUNTIME: "host" }).claudeAccounts.map(({ id }) => id)).toEqual(["claude", "claude-streaxfit"]);
    expect(loadConfig({ ...base, TESSERACT_RUNTIME: "host", TESSERACT_CLAUDE_ACCOUNTS: "work" }).claudeAccounts.map(({ id }) => id)).toEqual(["claude", "claude-work"]);
    expect(loadConfig(base).claudeAccounts.map(({ id }) => id)).toEqual(["claude"]);
  });

  test("finds accounts logged in after start without a restart, and with TESSERACT_CLAUDE_ACCOUNTS=auto", async () => {
    const home = makeTempDir("home");
    signIn(join(home, ".claude-work"));
    const base = { HOME: home, TESSERACT_WORKSPACE: join(home, "ws"), TESSERACT_TOKEN: "t", TESSERACT_RUNTIME: "host" };
    const config = loadConfig({ ...base, TESSERACT_CLAUDE_ACCOUNTS: "auto" });
    expect(config.claudeAccounts.map(({ id }) => id)).toEqual(["claude", "claude-work"]);
    signIn(join(home, ".claude-xeno"));
    await new Promise((resolve) => setTimeout(resolve, 2_100));
    expect(config.claudeAccounts.map(({ id }) => id)).toEqual(["claude", "claude-work", "claude-xeno"]);
    expect(config.claudeAccounts[2]).toEqual({
      id: "claude-xeno",
      configDir: join(home, ".claude-xeno"),
      globalConfig: join(home, ".claude-xeno", ".claude.json"),
      env: { CLAUDE_CONFIG_DIR: join(home, ".claude-xeno") },
    });
    config.claudeAccounts = config.claudeAccounts.slice(0, 1);
    expect(config.claudeAccounts.map(({ id }) => id)).toEqual(["claude"]);
  });
});
