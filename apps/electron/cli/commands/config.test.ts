import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname } from "node:path";
import { buildPairingLink } from "@tesseract/protocol";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SETTINGS_KEYS } from "../../src/core/config";
import { CLI_PREF_KEYS } from "../tui/constants";
import { runCli, tempSandbox, type Sandbox } from "../testing";

let sandbox: Sandbox;

function stored(): Record<string, unknown> {
  return JSON.parse(readFileSync(sandbox.configFile, "utf8")) as Record<string, unknown>;
}

function seed(data: Record<string, unknown>): void {
  mkdirSync(dirname(sandbox.configFile), { recursive: true });
  writeFileSync(sandbox.configFile, JSON.stringify(data));
}

beforeEach(() => {
  sandbox = tempSandbox();
});

afterEach(() => sandbox.cleanup());

describe("tesseract config", () => {
  it("prints the config path", async () => {
    expect((await runCli(sandbox, ["config", "path"])).out).toEqual([sandbox.configFile]);
  });

  it("sets typed settings and keeps unknown keys", async () => {
    seed({ custom: { keep: true } });
    expect((await runCli(sandbox, ["config", "set", "appearance", "Light"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "hostShellAutostart", "yes"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "zoom", "1.25"])).code).toBe(0);
    expect(stored()).toEqual({ custom: { keep: true }, appearance: "light", host_shell_autostart: true, zoom: 1.25 });
    expect((await runCli(sandbox, ["config", "get", "appearance"])).out).toEqual(["light"]);
  });

  it("turns optional features on and off", async () => {
    expect((await runCli(sandbox, ["config", "set", "features", "Sandbox"])).code).toBe(0);
    expect(stored()).toEqual({ features: "sandbox" });
    expect((await runCli(sandbox, ["config", "set", "features", "nope"])).code).toBe(64);
    expect((await runCli(sandbox, ["config", "unset", "features"])).code).toBe(0);
  });

  it("rejects invalid values and unknown keys without writing", async () => {
    const invalid = await runCli(sandbox, ["config", "set", "zoom", "9"]);
    expect(invalid.code).toBe(64);
    expect(invalid.err[0]).toContain("expected a number between 0.67 and 2");
    const unknown = await runCli(sandbox, ["config", "set", "mystery", "1"]);
    expect(unknown.code).toBe(64);
    expect(unknown.err[0]).toContain("--force");
    expect((await runCli(sandbox, ["config", "set", "mystery", "[1,2]", "--force"])).code).toBe(0);
    expect(stored()).toEqual({ mystery: [1, 2] });
  });

  it("never prints or sets the token directly", async () => {
    seed({
      url: "http://127.0.0.1:7700",
      token: "secret-token-value",
      machines: [{ url: "http://100.64.0.2:7700", name: "workstation", token: "nested-machine-secret" }],
    });
    const all = await runCli(sandbox, ["config", "get", "--json"]);
    expect(all.out.join("\n")).not.toContain("secret-token-value");
    expect(all.out.join("\n")).not.toContain("nested-machine-secret");
    expect((await runCli(sandbox, ["config", "get", "token"])).out).toEqual(["…"]);
    expect((await runCli(sandbox, ["config", "get", "token", "--reveal"])).out).toEqual(["secret-token-value"]);
    expect((await runCli(sandbox, ["config", "set", "token", "x"])).code).toBe(64);
  });

  it("stores a connection from a pairing link and forgets it again", async () => {
    seed({ tokenSealed: "old", appearance: "dark" });
    const link = buildPairingLink({ url: "http://100.64.0.2:7700", token: "a".repeat(43), name: "studio" });
    expect((await runCli(sandbox, ["config", "set", "link", link])).code).toBe(0);
    expect(stored()).toMatchObject({ url: "http://100.64.0.2:7700", token: "a".repeat(43), name: "studio", appearance: "dark" });
    expect(stored().tokenSealed).toBeUndefined();
    expect((await runCli(sandbox, ["config", "unset", "link"])).code).toBe(0);
    expect(stored()).toEqual({ appearance: "dark" });
  });

  it("reports a missing key as an error", async () => {
    const result = await runCli(sandbox, ["config", "get", "androidAvd", "--json"]);
    expect(result.code).toBe(1);
    expect(JSON.parse(result.out.join("\n"))).toMatchObject({ ok: false, error: { code: "not_found" } });
  });

  it("supports all expanded AppSettings and CLI preference keys", async () => {
    expect((await runCli(sandbox, ["config", "set", "interfaceFont", "inter"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "codeFont", "jetbrains-mono"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "windowZoom", '{"float":1.25}'])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "sidebarHidden", "true"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "hostShellIos", "on"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "hostTailnet", "on"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "incognito", "true"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "claudeChatTitles", "false"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "remoteDesktopPolicy", "control"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "apnsKeyFile", "/home/me/AuthKey.p8"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "apnsKeyFile", ""])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "apnsTeamId", ""])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "vimMode", "true"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "vimEscape", "fd"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "vimEscape", ""])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "keyPrefix", ""])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "keyLeader", "Space"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "keybindings", '{"diff":[{"keys":"Leader g d","when":""}]}'])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "readAloudRate", "1.5"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "readAloudVoice", ""])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "cliDiffLayout", "unified"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "cliSidebar", "false"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "cliShowThinking", "true"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "cliShowTools", "false"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "cliFollowNvimPalette", "true"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "cliDefaultMode", "acceptEdits"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "cliNvimTheme", "true"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "set", "cliTerminalTheme", "false"])).code).toBe(0);

    expect(stored()).toMatchObject({
      interfaceFont: "inter",
      codeFont: "jetbrains-mono",
      windowZoom: { float: 1.25 },
      sidebarHidden: true,
      host_shell_ios: true,
      host_tailnet: "on",
      incognito: true,
      claudeChatTitles: false,
      remoteDesktopPolicy: "control",
      apnsKeyFile: "",
      apnsTeamId: "",
      vimMode: true,
      vimEscape: "",
      keyPrefix: "",
      keyLeader: "Space",
      keybindings: { diff: [{ keys: "Leader g d", when: "" }] },
      readAloudRate: 1.5,
      readAloudVoice: "",
      cliDiffLayout: "unified",
      cliSidebar: false,
      cliShowThinking: true,
      cliShowTools: false,
      cliFollowNvimPalette: true,
      cliDefaultMode: "acceptEdits",
      cliNvimTheme: true,
      cliTerminalTheme: false,
    });

    expect((await runCli(sandbox, ["config", "set", "vimEscape", "a"])).code).toBe(64);
    expect((await runCli(sandbox, ["config", "set", "vimEscape", "abcd"])).code).toBe(64);
    expect((await runCli(sandbox, ["config", "set", "windowZoom", '{"bogus":1}'])).code).toBe(64);
    expect((await runCli(sandbox, ["config", "set", "windowZoom", '{"float":4}'])).code).toBe(64);
    expect((await runCli(sandbox, ["config", "set", "keybindings", '{"diff":"bad"}'])).code).toBe(64);
    expect((await runCli(sandbox, ["config", "set", "readAloudRate", "9"])).code).toBe(64);
    expect((await runCli(sandbox, ["config", "set", "cliDefaultMode", "invalid"])).code).toBe(64);
    expect((await runCli(sandbox, ["config", "set", "cliDiffLayout", "wide"])).code).toBe(64);
    expect((await runCli(sandbox, ["config", "set", "keyLeader", ""])).code).toBe(64);
  });

  it("lists all typed config keys with defaults, set state and secret redaction", async () => {
    seed({ url: "http://100.64.0.1:7700", token: "secret-token-value", appearance: "light" });
    const res = await runCli(sandbox, ["config", "list", "--json"]);
    expect(res.code).toBe(0);
    const output = res.out.join("\n");
    expect(output).not.toContain("secret-token-value");
    const rows = JSON.parse(output) as Array<{ key: string; value: unknown; state: string }>;
    const byKey = new Map(rows.map((row) => [row.key, row]));
    for (const key of Object.values(SETTINGS_KEYS)) expect(byKey.has(key)).toBe(true);
    for (const key of Object.values(CLI_PREF_KEYS)) expect(byKey.has(key)).toBe(true);
    expect(byKey.get("appearance")).toMatchObject({ value: "light", state: "set" });
    expect(byKey.get("vimMode")).toMatchObject({ value: false, state: "default" });
    expect(byKey.get("androidAvd")).toMatchObject({ value: null, state: "unset" });
    expect(byKey.get("token")).toMatchObject({ value: "…", state: "read-only" });
  });

  it("manages saved machines with list, add and use", async () => {
    const link1 = buildPairingLink({ url: "http://100.64.0.2:7700", token: "a".repeat(43), name: "workstation" });
    const link2 = buildPairingLink({ url: "http://100.64.0.3:7700", token: "b".repeat(43), name: "northwind" });
    expect((await runCli(sandbox, ["config", "machines", "add", link1])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "machines", "add", link2])).code).toBe(0);

    const listed = await runCli(sandbox, ["config", "machines", "list", "--json"]);
    expect(listed.code).toBe(0);
    expect(listed.out.join("\n")).not.toContain("a".repeat(43));
    expect(JSON.parse(listed.out.join("\n"))).toEqual([
      { name: "workstation", url: "http://100.64.0.2:7700", type: "remote", active: false },
      { name: "northwind", url: "http://100.64.0.3:7700", type: "remote", active: true },
    ]);

    expect((await runCli(sandbox, ["config", "machines", "use", "WORKSTATION"])).code).toBe(0);
    expect(stored()).toMatchObject({ url: "http://100.64.0.2:7700", name: "workstation" });
    expect((await runCli(sandbox, ["config", "machines", "use", "missing"])).code).toBe(1);
    expect((await runCli(sandbox, ["config", "machines", "add", "not-a-link"])).code).toBe(64);
  });
});

describe("tesseract config controller subcommands", () => {
  const TOKEN = "t".repeat(43);
  let server: Server;
  let requests: Array<{ method?: string; url?: string; body: unknown }>;
  let sttStatus: Record<string, unknown>;
  let providerSettings: Record<string, unknown>;
  let accountList: Record<string, unknown>;
  let ttsStatus: Record<string, unknown>;

  beforeEach(async () => {
    requests = [];
    sttStatus = {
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
    providerSettings = {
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
          version: "1.2.3",
          resolvedPath: "/usr/bin/claude",
          auth: { state: "signed_in", label: "Max" },
          config: { binaryPath: null, homePath: null, launchArgs: [] },
          env: [],
          models: [],
          defaultEfforts: ["low", "high"],
          checkedAt: null,
        },
      ],
      defaultSelection: { providerId: "claude", model: "sonnet", effort: "high" },
    };
    accountList = {
      defaultAccountId: "claude",
      accounts: [
        {
          id: "claude",
          kind: "config_dir",
          primary: true,
          present: true,
          loggedIn: true,
          account: { email: "me@example.com", displayName: "Me", organization: null },
          subscriptionType: "max",
          credentialsExpiresAt: null,
          settingsPresent: true,
          configDir: "/home/me/.claude",
        },
      ],
    };
    ttsStatus = {
      supported: true,
      voices: [
        {
          id: "en_US-lessac-medium",
          name: "Lessac",
          accent: "US",
          quality: "medium",
          sizeBytes: 64_000_000,
          installed: true,
          installing: false,
          progress: 1,
          error: null,
        },
      ],
    };
    server = createServer((req, res) => {
      let raw = "";
      req.on("data", (chunk) => (raw += chunk));
      req.on("end", () => {
        const body = raw ? JSON.parse(raw) : null;
        requests.push({ method: req.method, url: req.url, body });
        const send = (payload: unknown) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(payload));
        if (req.url === "/v1/stt") {
          if (req.method === "PUT" && body && typeof body === "object") {
            const patch = body as Record<string, unknown>;
            if ("profile" in patch) sttStatus = { ...sttStatus, profile: patch.profile };
            if ("geminiApiKey" in patch) {
              sttStatus = {
                ...sttStatus,
                gemini: { ...(sttStatus.gemini as Record<string, unknown>), configured: patch.geminiApiKey !== null },
              };
            }
            if ("geminiModel" in patch) {
              sttStatus = {
                ...sttStatus,
                gemini: {
                  ...(sttStatus.gemini as Record<string, unknown>),
                  model: patch.geminiModel === null ? "gemini-2.5-flash" : patch.geminiModel,
                },
              };
            }
          }
          return send(sttStatus);
        }
        if (req.url === "/v1/providers") return send(providerSettings);
        if (req.url === "/v1/providers/default" && req.method === "PUT") {
          providerSettings = { ...providerSettings, defaultSelection: body };
          return send(providerSettings);
        }
        if (req.url?.startsWith("/v1/providers/") && req.method === "PATCH") return send(providerSettings);
        if (req.url === "/v1/providers/refresh" && req.method === "POST") return send(providerSettings);
        if (req.url === "/v1/claude/accounts") return send(accountList);
        if (req.url === "/v1/claude/accounts/default" && req.method === "PUT") {
          accountList = { ...accountList, defaultAccountId: (body as { accountId: string }).accountId };
          return send(accountList);
        }
        if (req.url === "/v1/claude/limits") {
          return send({
            fetchedAt: "2026-01-01T00:00:00.000Z",
            accounts: [{ accountId: "claude", session: { utilization: 42, resetsAt: null }, weekly: null, weeklyOpus: null, weeklySonnet: null, error: null }],
          });
        }
        if (req.url === "/v1/claude/auth") {
          return send({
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
          });
        }
        if (req.url === "/v1/tts") return send(ttsStatus);
        if (req.url?.startsWith("/v1/tts/voices/") && req.method === "POST") return send(ttsStatus);
        if (req.url?.startsWith("/v1/tts/voices/") && req.method === "DELETE") return send(ttsStatus);
        res.writeHead(404).end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    seed({ url: `http://127.0.0.1:${port}`, token: TOKEN, name: "workstation" });
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it("reads, sets and unsets controller-backed keys without leaking secrets", async () => {
    expect((await runCli(sandbox, ["config", "get", "geminiApiKey"])).out).toEqual(["configured"]);
    const savedKey = await runCli(sandbox, ["config", "set", "geminiApiKey", "AIza-secret-123"]);
    expect(savedKey.code).toBe(0);
    expect(savedKey.out.join("\n")).not.toContain("AIza-secret-123");
    expect(requests.at(-1)).toMatchObject({ method: "PUT", url: "/v1/stt", body: { geminiApiKey: "AIza-secret-123" } });

    expect((await runCli(sandbox, ["config", "unset", "geminiApiKey"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "get", "geminiApiKey"])).out).toEqual(["unset"]);

    expect((await runCli(sandbox, ["config", "set", "sttProfile", "balanced"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "get", "sttProfile"])).out).toEqual(["balanced"]);
    expect((await runCli(sandbox, ["config", "unset", "sttProfile"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "get", "sttProfile"])).out).toEqual(["off"]);

    expect((await runCli(sandbox, ["config", "set", "defaultAccount", "claude-work"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "get", "defaultAccount"])).out).toEqual(["claude-work"]);
    expect((await runCli(sandbox, ["config", "unset", "defaultAccount"])).code).toBe(64);

    expect((await runCli(sandbox, ["config", "get", "defaultProvider"])).out).toEqual(["claude"]);
    expect((await runCli(sandbox, ["config", "set", "defaultModel", "opus"])).code).toBe(0);
    expect(requests.at(-1)).toMatchObject({
      method: "PUT",
      url: "/v1/providers/default",
      body: { providerId: "claude", model: "opus", effort: "high" },
    });
    expect((await runCli(sandbox, ["config", "set", "defaultProvider", "codex"])).code).toBe(0);
    expect(requests.at(-1)).toMatchObject({
      method: "PUT",
      url: "/v1/providers/default",
      body: { providerId: "codex", model: null, effort: null },
    });
    expect((await runCli(sandbox, ["config", "unset", "defaultEffort"])).code).toBe(0);
  });

  it("handles providers, accounts, stt and tts subcommands", async () => {
    expect((await runCli(sandbox, ["config", "providers", "list"])).out.join("\n")).toContain("claude");
    expect((await runCli(sandbox, ["config", "providers", "default", "claude", "opus", "max"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "providers", "disable", "claude"])).code).toBe(0);
    expect(requests.at(-1)).toMatchObject({ method: "PATCH", url: "/v1/providers/claude", body: { enabled: false } });
    expect((await runCli(sandbox, ["config", "providers", "enable", "claude"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "providers", "refresh", "claude"])).code).toBe(0);

    expect((await runCli(sandbox, ["config", "accounts", "list"])).out.join("\n")).toContain("claude");
    expect((await runCli(sandbox, ["config", "accounts", "default", "claude"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "accounts", "limits"])).out.join("\n")).toContain("42%");
    expect((await runCli(sandbox, ["config", "accounts", "auth"])).out.join("\n")).toContain("credentials");

    expect((await runCli(sandbox, ["config", "stt", "status"])).out.join("\n")).toContain("whisper.cpp");
    expect((await runCli(sandbox, ["config", "stt", "profile", "performance"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "stt", "model", "default"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "stt", "key", "AIza-from-arg"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "stt", "key", ""])).code).toBe(64);

    expect((await runCli(sandbox, ["config", "tts", "status"])).out.join("\n")).toContain("en_US-lessac-medium");
    expect((await runCli(sandbox, ["config", "tts", "install", "en_US-lessac-medium"])).code).toBe(0);
    expect((await runCli(sandbox, ["config", "tts", "delete", "en_US-lessac-medium"])).code).toBe(0);
  });
});
