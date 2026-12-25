import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TesseractClient } from "@tesseract/client";
import type { ClaudeAccountList, ClaudeAuthStatus, ProviderSettings, SttStatus, TtsStatus } from "@tesseract/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PathEnvironment } from "../../src/core/paths";
import {
  applyRemoteSetting,
  buildSettingItems,
  isRemoteSettingKey,
  loadTuiConfig,
  readCliPrefs,
  readMachineEntries,
  saveConfigKey,
  settingItemsForSection,
  unsetConfigKey,
} from "./settings";

let dir: string;
let configFile: string;
let paths: PathEnvironment;

const providerSettings: ProviderSettings = {
  providers: [
    {
      id: "claude",
      agent: "claude",
      builtIn: true,
      name: "Claude",
      accentColor: null,
      enabled: true,
      state: "ready",
      message: null,
      version: "1.0.0",
      resolvedPath: "/usr/bin/claude",
      auth: { state: "signed_in", label: "Max" },
      config: { binaryPath: null, homePath: null, launchArgs: ["--flag"] },
      env: [],
      models: [{ id: "sonnet", label: "Sonnet", efforts: ["low", "high"], custom: false, hidden: false, favorite: true }],
      defaultEfforts: ["low", "high"],
      checkedAt: null,
    },
  ],
  defaultSelection: { providerId: "claude", model: "sonnet", effort: "high" },
};

const claudeAccounts: ClaudeAccountList = {
  defaultAccountId: "claude",
  accounts: [
    {
      id: "claude",
      kind: "config_dir",
      primary: true,
      present: true,
      loggedIn: true,
      account: { email: "me@northwind.test", displayName: "Me", organization: null },
      subscriptionType: "max",
      credentialsExpiresAt: null,
      settingsPresent: true,
      configDir: "/home/me/.claude",
    },
  ],
};

const claudeAuth: ClaudeAuthStatus = {
  available: true,
  method: "credentials",
  loggedIn: true,
  sources: { oauthToken: false, credentials: true, apiKey: false },
  oauthTokenFromEnv: false,
  account: null,
  subscriptionType: "max",
  credentialsExpiresAt: null,
  settingsPresent: true,
  configDir: "/home/me/.claude",
  importedAt: null,
};

const sttStatus: SttStatus = {
  profile: "eco",
  profiles: [],
  engine: "whisper.cpp",
  ready: true,
  reason: null,
  model: "base",
  cpus: 4,
  busy: false,
  queued: 0,
  gemini: { configured: true, model: "gemini-2.5-flash", source: "settings" },
};

const ttsStatus: TtsStatus = {
  supported: true,
  voices: [
    {
      id: "en_US-lessac-medium",
      name: "Lessac",
      accent: "US",
      quality: "medium",
      sizeBytes: 1024,
      installed: true,
      installing: false,
      progress: 1,
      error: null,
    },
  ],
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tesseract-tui-settings-"));
  configFile = join(dir, "config.json");
  paths = { platform: "linux", env: {}, home: "/home/me" };
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("tui settings helpers", () => {
  it("reads CLI prefs with defaults and guards invalid values", () => {
    expect(readCliPrefs({})).toEqual({
      diffLayout: "split",
      sidebarOpen: true,
      showThinking: false,
      showTools: true,
      followNvimPalette: false,
      defaultMode: "bypassPermissions",
      nvimTheme: false,
      terminalTheme: true,
    });
    expect(
      readCliPrefs({
        cliDiffLayout: "unified",
        cliSidebar: false,
        cliShowThinking: true,
        cliShowTools: false,
        cliFollowNvimPalette: true,
        cliDefaultMode: "plan",
        cliNvimTheme: true,
        cliTerminalTheme: false,
      }),
    ).toEqual({
      diffLayout: "unified",
      sidebarOpen: false,
      showThinking: true,
      showTools: false,
      followNvimPalette: true,
      defaultMode: "plan",
      nvimTheme: true,
      terminalTheme: false,
    });
    expect(readCliPrefs({ cliDiffLayout: "bogus", cliDefaultMode: "nope" })).toMatchObject({
      diffLayout: "split",
      defaultMode: "bypassPermissions",
    });
  });

  it("reads saved machine entries and marks the active one", () => {
    const entries = readMachineEntries({
      url: "http://100.64.0.2:7700",
      machines: [
        { url: "http://127.0.0.1:7702", name: "workstation", token: "tok-direct", direct: true, local: true },
        { url: "http://100.64.0.2:7700", name: "northwind", token: "tok-remote" },
        { url: "http://100.64.0.3:7700", tokenSealed: "sealed" },
      ],
    });
    expect(entries).toEqual([
      { url: "http://127.0.0.1:7702", name: "workstation", token: "tok-direct", direct: true, local: true },
      { url: "http://100.64.0.2:7700", name: "northwind", token: "tok-remote", active: true },
      { url: "http://100.64.0.3:7700", name: null, token: "" },
    ]);
  });

  it("loads, saves and unsets local config keys", async () => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(configFile, JSON.stringify({ appearance: "dark" }));
    const saved = await saveConfigKey(configFile, paths, "cliDiffLayout", "unified");
    expect(saved.prefs.diffLayout).toBe("unified");
    const removed = await unsetConfigKey(configFile, paths, "cliDiffLayout");
    expect(removed.prefs.diffLayout).toBe("split");
    const reloaded = await loadTuiConfig(configFile);
    expect(reloaded.settings.appearance).toBe("dark");
  });

  it("builds setting items across all sections and hides secrets/emails in incognito", async () => {
    writeFileSync(
      configFile,
      JSON.stringify({
        incognito: true,
        url: "http://100.64.0.2:7700",
        token: "top-secret-token",
        machines: [{ url: "http://100.64.0.2:7700", name: "northwind", token: "top-secret-token" }],
      }),
    );
    const snapshot = await loadTuiConfig(configFile);
    const items = buildSettingItems(snapshot, { providerSettings, claudeAccounts, claudeAuth, sttStatus, ttsStatus });
    const serialized = JSON.stringify(items);
    expect(serialized).not.toContain("top-secret-token");
    expect(serialized).not.toContain("me@northwind.test");
    expect(settingItemsForSection(items, "appearance").some((item) => item.key === "darkTheme")).toBe(true);
    expect(settingItemsForSection(items, "chat").some((item) => item.key === "cliDiffLayout")).toBe(true);
    expect(settingItemsForSection(items, "keybindings").some((item) => item.key === "vimEscape")).toBe(true);
    expect(settingItemsForSection(items, "providers").some((item) => item.key === "provider:claude:enabled")).toBe(true);
    expect(settingItemsForSection(items, "accounts").some((item) => item.key === "claudeToken")).toBe(true);
    expect(settingItemsForSection(items, "voice").some((item) => item.key === "geminiApiKey")).toBe(true);
    expect(settingItemsForSection(items, "system").some((item) => item.key === "remoteDesktopPolicy")).toBe(true);
    expect(settingItemsForSection(items, "machines").some((item) => item.key === "machine:http://100.64.0.2:7700")).toBe(true);
  });

  it("identifies and applies remote setting keys via TesseractClient", async () => {
    expect(isRemoteSettingKey("defaultProvider")).toBe(true);
    expect(isRemoteSettingKey("provider:claude:enabled")).toBe(true);
    expect(isRemoteSettingKey("provider:claude:launchArgs")).toBe(true);
    expect(isRemoteSettingKey("provider:BAD:enabled")).toBe(false);
    expect(isRemoteSettingKey("appearance")).toBe(false);

    const client = {
      providers: vi.fn().mockResolvedValue(providerSettings),
      setDefaultProvider: vi.fn().mockResolvedValue(providerSettings),
      setDefaultClaudeAccount: vi.fn().mockResolvedValue(claudeAccounts),
      setClaudeToken: vi.fn().mockResolvedValue(claudeAccounts),
      clearClaudeToken: vi.fn().mockResolvedValue(claudeAccounts),
      updateStt: vi.fn().mockResolvedValue(sttStatus),
      updateProvider: vi.fn().mockResolvedValue(providerSettings),
      refreshProviders: vi.fn().mockResolvedValue(providerSettings),
    } as unknown as TesseractClient;

    await applyRemoteSetting(client, "defaultProvider", "codex");
    expect(client.setDefaultProvider).toHaveBeenCalledWith({ providerId: "codex", model: null, effort: null });
    await applyRemoteSetting(client, "defaultModel", "default");
    expect(client.setDefaultProvider).toHaveBeenLastCalledWith({ providerId: "claude", model: null, effort: "high" });
    await applyRemoteSetting(client, "defaultEffort", "low");
    expect(client.setDefaultProvider).toHaveBeenLastCalledWith({ providerId: "claude", model: "sonnet", effort: "low" });
    await applyRemoteSetting(client, "defaultAccount", "claude-work");
    expect(client.setDefaultClaudeAccount).toHaveBeenCalledWith({ accountId: "claude-work" });
    await applyRemoteSetting(client, "claudeToken", "sk-oauth-test");
    expect(client.setClaudeToken).toHaveBeenCalledWith({ token: "sk-oauth-test" });
    await applyRemoteSetting(client, "claudeToken", "clear");
    expect(client.clearClaudeToken).toHaveBeenCalled();
    await applyRemoteSetting(client, "sttProfile", "balanced");
    expect(client.updateStt).toHaveBeenCalledWith({ profile: "balanced" });
    await applyRemoteSetting(client, "geminiModel", "default");
    expect(client.updateStt).toHaveBeenLastCalledWith({ geminiModel: null });
    await applyRemoteSetting(client, "geminiApiKey", "");
    expect(client.updateStt).toHaveBeenLastCalledWith({ geminiApiKey: null });
    await applyRemoteSetting(client, "provider:claude:enabled", "false");
    expect(client.updateProvider).toHaveBeenCalledWith("claude", { enabled: false });
    await applyRemoteSetting(client, "provider:claude:binaryPath", "/usr/local/bin/claude");
    expect(client.updateProvider).toHaveBeenLastCalledWith("claude", { config: { binaryPath: "/usr/local/bin/claude" } });
    await applyRemoteSetting(client, "provider:claude:homePath", "");
    expect(client.updateProvider).toHaveBeenLastCalledWith("claude", { config: { homePath: null } });
    await applyRemoteSetting(client, "provider:claude:launchArgs", '["--a","--b"]');
    expect(client.updateProvider).toHaveBeenLastCalledWith("claude", { config: { launchArgs: ["--a", "--b"] } });
    await applyRemoteSetting(client, "providerRefresh", "claude");
    expect(client.refreshProviders).toHaveBeenCalledWith({ id: "claude" });
    await expect(applyRemoteSetting(client, "sttProfile", "invalid")).rejects.toThrow();
    await expect(applyRemoteSetting(client, "unknownKey", "x")).rejects.toThrow();
  });
});
