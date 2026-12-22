import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildPairingLink,
  HostHealthSchema,
  HostWorkspaceAccessSchema,
  parsePairingLink,
  TerminalInfoSchema,
  TerminalListSchema,
  TerminalServerMessageSchema,
  TicketSchema,
  type HostWorkspaceAccess,
  type TerminalInfo,
} from "@tesseract/protocol";
import { runCli, type Output } from "../src/cli/commands";
import { silentLogger } from "../src/core/logger";
import { HostConfigError, hostToolPath, loadHostConfig, servedUrl, tailscaleBin, validateBind, type HostConfig } from "../src/host/config";
import { startHostShell, type HostShell } from "../src/host/server";
import { androidCli, androidLinkTarget } from "../src/host/cli";
import { HostStateStore } from "../src/host/state";
import { HOST_CLAUDE, hostClaudeArgs, hostClaudeArgv, hostShellEnv } from "../src/host/terminals";
import { makeTempDir, removeTempDirs, WsClient } from "./helpers";


let shell: HostShell | null = null;
let config: HostConfig;
let store: HostStateStore;
let base: string;
let token: string;

function hostConfig(): HostConfig {
  const dir = makeTempDir("host");
  return {
    ...loadHostConfig({ HOME: dir, TESSERACT_HOST_SHELL_DIR: join(dir, "state"), SHELL: "/bin/sh" }, { bind: "127.0.0.1", port: "0" }),
    shell: ["/bin/sh"],
  };
}

async function start(options: { claudeBin?: string; workspace?: () => HostWorkspaceAccess | null } = {}): Promise<void> {
  config = hostConfig();
  store = new HostStateStore(config.stateDir, config.stateFile);
  shell = startHostShell(config, { logger: silentLogger, localLink: null, stopGraceMs: 500, claudeBin: options.claudeBin, workspace: options.workspace ?? (() => null) });
  base = shell.url.href.replace(/\/$/, "");
  token = store.ensureToken();
}

async function call(method: string, path: string, auth: string | null, body?: unknown): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = {};
  if (auth) headers.Authorization = `Bearer ${auth}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

afterEach(async () => {
  await shell?.stop();
  shell = null;
});

afterAll(() => removeTempDirs());

describe("bind validation", () => {
  test("accepts loopback and Tailscale addresses only", () => {
    expect(validateBind("127.0.0.1")).toBe("127.0.0.1");
    expect(validateBind("100.64.0.1")).toBe("100.64.0.1");
    expect(validateBind("100.127.255.254")).toBe("100.127.255.254");
    for (const address of ["0.0.0.0", "192.168.1.10", "100.128.0.1", "10.0.0.1", "::", "localhost", "256.1.1.1"]) {
      expect(() => validateBind(address)).toThrow(HostConfigError);
    }
  });

  test("refuses empty and wildcard binds from the environment", () => {
    for (const bind of ["", " ", "::", "0.0.0.0"]) {
      expect(() => loadHostConfig({ TESSERACT_HOST_SHELL_BIND: bind, HOME: "/tmp" })).toThrow(HostConfigError);
    }
    expect(() => loadHostConfig({ TESSERACT_HOST_SHELL_PORT: "70000", TESSERACT_HOST_SHELL_BIND: "127.0.0.1" })).toThrow(HostConfigError);
  });

  test("defaults the state dir under XDG_CONFIG_HOME and the public url to the bind", () => {
    const loaded = loadHostConfig({ XDG_CONFIG_HOME: "/x/cfg", HOME: "/x", TESSERACT_HOST_SHELL_BIND: "100.100.1.2" });
    expect(loaded.stateFile).toBe("/x/cfg/tesseract/host-shell/state.json");
    expect(loaded.publicUrl).toBe("http://100.100.1.2:7701");
    expect(loadHostConfig({ HOME: "/x" }, {}, false).stateDir).toBe("/x/.config/tesseract/host-shell");
  });

  test("defaults the shell to zsh on macOS and keeps SHELL when set", () => {
    const bind = { TESSERACT_HOST_SHELL_BIND: "127.0.0.1", HOME: "/x", PATH: "" };
    expect(loadHostConfig(bind, {}, true, "darwin").shell).toEqual(["/bin/zsh", "-l"]);
    expect(loadHostConfig(bind, {}, true, "linux").shell).toEqual(["bash", "-l"]);
    expect(loadHostConfig({ ...bind, SHELL: "/bin/fish" }, {}, true, "darwin").shell).toEqual(["/bin/fish", "-l"]);
    expect(loadHostConfig(bind, {}, true, "darwin").android.isolation).toBe("none");
  });

  test("finds tailscale on PATH, Homebrew's prefixes, or inside the macOS app", () => {
    expect(hostToolPath({ PATH: "/usr/bin:/bin" }, "darwin")).toBe("/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin");
    expect(hostToolPath({ PATH: "/usr/bin:/bin" }, "linux")).toBe("/usr/bin:/bin");
    expect(hostToolPath({}, "darwin")).toBe("/opt/homebrew/bin:/usr/local/bin");
    const bin = join(makeTempDir("tailscale-bin"), "bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, "tailscale"), "#!/bin/sh\n", { mode: 0o755 });
    expect(tailscaleBin({ PATH: bin }, "linux", () => false)).toBe(join(bin, "tailscale"));
    expect(tailscaleBin({ PATH: "" }, "linux", () => true)).toBeNull();
    const homebrew = Bun.which("tailscale", { PATH: "/opt/homebrew/bin:/usr/local/bin" });
    expect(tailscaleBin({ PATH: bin }, "darwin", () => true)).toBe("/Applications/Tailscale.app/Contents/MacOS/Tailscale");
    expect(tailscaleBin({ PATH: "" }, "darwin", () => false)).toBe(homebrew);
  });

  test("finds the tailscale serve HTTPS url that proxies to the daemon", () => {
    const web = (hostPort: string, proxy: string) => ({ [hostPort]: { Handlers: { "/": { Proxy: proxy } } } });
    const status = { Web: { ...web("box.tail1.ts.net:443", "http://100.85.0.1:7700"), ...web("box.tail1.ts.net:8443", "http://100.85.0.1:7701") } };
    expect(servedUrl(status, "100.85.0.1", 7701)).toBe("https://box.tail1.ts.net:8443");
    expect(servedUrl(status, "100.85.0.1", 7700)).toBe("https://box.tail1.ts.net");
    expect(servedUrl(status, "100.85.0.2", 7701)).toBeNull();
    expect(servedUrl({ Web: web("box.tail1.ts.net:443", "http://localhost:7701/") }, "127.0.0.1", 7701)).toBe("https://box.tail1.ts.net");
    expect(servedUrl({}, "100.85.0.1", 7701)).toBeNull();
  });

  test("children never see host shell variables", () => {
    expect(hostShellEnv({ TESSERACT_HOST_SHELL_DIR: "/s", PATH: "/bin" })).toEqual({ PATH: "/bin" });
  });
});

describe("state", () => {
  test("is written 0600 in a 0700 directory", async () => {
    await start();
    expect(statSync(config.stateDir).mode & 0o777).toBe(0o700);
    expect(statSync(config.stateFile).mode & 0o777).toBe(0o600);
  });

  test("drops the PIN fields an older version left behind", async () => {
    await start();
    writeFileSync(config.stateFile, JSON.stringify({ ...store.read(), pinHash: "$argon2id$x", pinSetAt: "2026-10-01T10:00:00.000Z", failures: 2, lockedUntil: null, lockouts: 1 }));
    expect((await call("GET", "/v1/terminals", token)).status).toBe(200);
    store.updateToolchain({ javaHome: "/jdk" });
    expect(readFileSync(config.stateFile, "utf8")).not.toMatch(/pin|lock|failures/i);
    expect(store.read().token).toBe(token);
  });
});

describe("auth", () => {
  test("health is public and versioned", async () => {
    await start();
    const result = await call("GET", "/v1/health", null);
    expect(HostHealthSchema.parse(result.body)).toMatchObject({ ok: true, service: "host-shell", hostId: config.hostId });
  });

  test("every other route needs the host token, and nothing else", async () => {
    await start();
    for (const auth of [null, "wrong"]) {
      expect((await call("GET", "/v1/terminals", auth)).status).toBe(401);
      expect((await call("POST", "/v1/auth/ticket", auth)).status).toBe(401);
    }
    expect((await call("GET", "/v1/terminals", token)).status).toBe(200);
    expect((await call("POST", "/v1/auth/ticket", token)).status).toBe(200);
  });

  test("a rotated token stops the old one at once", async () => {
    await start();
    const next = store.rotateToken();
    expect((await call("GET", "/v1/terminals", token)).status).toBe(401);
    expect((await call("GET", "/v1/terminals", next)).status).toBe(200);
  });
});

describe("terminals", () => {
  test("create, stream, survive a rotated token, close", async () => {
    await start();
    const created = await call("POST", "/v1/terminals", token, { kind: "shell", cols: 80, rows: 24 });
    expect(created.status).toBe(201);
    const info: TerminalInfo = TerminalInfoSchema.parse(created.body);
    expect(info).toMatchObject({ kind: "shell", projectId: null, cwd: config.home, state: "running" });
    expect(TerminalListSchema.parse((await call("GET", "/v1/terminals", token)).body).map((entry) => entry.id)).toEqual([info.id]);

    const { ticket } = TicketSchema.parse((await call("POST", "/v1/auth/ticket", token)).body);
    const socket = await WsClient.connect(`${base.replace(/^http/, "ws")}/v1/terminals/${info.id}/stream?ticket=${ticket}`);
    socket.send({ type: "input", data: "echo host-$((40+2)) $TESSERACT_HOST_SHELL_DIR.\r" });
    const text = () =>
      socket.messages
        .map((message) => TerminalServerMessageSchema.parse(message))
        .map((message) => (message.type === "output" ? message.data : ""))
        .join("");
    await socket.waitFor(() => text().includes("host-42 ."), 8_000);

    const fresh = store.rotateToken();
    socket.send({ type: "input", data: "echo still-open\r" });
    await socket.waitFor(() => text().includes("still-open"), 8_000);
    expect((await call("POST", "/v1/auth/ticket", token)).status).toBe(401);

    const closed = await call("DELETE", `/v1/terminals/${info.id}`, fresh);
    expect(closed.status).toBe(200);
    expect(closed.body.state).toBe("exited");
    await socket.closed;
  });

  test("refuses claude terminals without a folder, projects, reused tickets and unknown ids", async () => {
    await start();
    expect((await call("POST", "/v1/terminals", token, { kind: "claude", cols: 80, rows: 24 })).status).toBe(400);
    expect((await call("POST", "/v1/terminals", token, { kind: "shell", projectId: "x", cols: 80, rows: 24 })).status).toBe(400);
    expect((await call("DELETE", "/v1/terminals/trm_missing", token)).status).toBe(404);
    const info = TerminalInfoSchema.parse((await call("POST", "/v1/terminals", token, { kind: "shell", cols: 80, rows: 24 })).body);
    const { ticket } = TicketSchema.parse((await call("POST", "/v1/auth/ticket", token)).body);
    const ws = `${base.replace(/^http/, "ws")}/v1/terminals/${info.id}/stream?ticket=${ticket}`;
    const socket = await WsClient.connect(ws);
    socket.close();
    await expect(WsClient.connect(ws)).rejects.toThrow();
    await call("DELETE", `/v1/terminals/${info.id}`, token);
  });

  test("opens in a host folder and refuses relative or missing ones", async () => {
    await start();
    const folder = join(config.home, "repo");
    mkdirSync(folder, { recursive: true });
    const created = await call("POST", "/v1/terminals", token, { kind: "shell", cols: 80, rows: 24, cwd: folder });
    expect(created.status).toBe(201);
    const info = TerminalInfoSchema.parse(created.body);
    expect(info.cwd).toBe(folder);
    expect(info.title).toEndWith("· repo");
    expect((await call("POST", "/v1/terminals", token, { kind: "shell", cols: 80, rows: 24, cwd: "repo" })).status).toBe(400);
    expect((await call("POST", "/v1/terminals", token, { kind: "shell", cols: 80, rows: 24, cwd: join(folder, "missing") })).status).toBe(404);
    await call("DELETE", `/v1/terminals/${info.id}`, token);
  });

  test("serves the host terminal page, marked as running on this computer", async () => {
    await start();
    const response = await fetch(`${base}/ui/terminal`);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("<html");
    expect(html).toContain('data-origin="host"');
    expect(html).toContain("data-host-strip");
  });

  test("the page reads its terminal with an unused ticket, which still opens the stream", async () => {
    await start();
    const info = TerminalInfoSchema.parse((await call("POST", "/v1/terminals", token, { kind: "shell", cols: 80, rows: 24 })).body);
    expect((await call("GET", `/v1/terminals/${info.id}`, token)).body).toMatchObject({ id: info.id, kind: "shell" });
    expect((await call("GET", `/v1/terminals/${info.id}?ticket=forged`, null)).status).toBe(401);
    const { ticket } = TicketSchema.parse((await call("POST", "/v1/auth/ticket", token)).body);
    const read = await call("GET", `/v1/terminals/${info.id}?ticket=${ticket}`, null);
    expect(read.status).toBe(200);
    expect(TerminalInfoSchema.parse(read.body)).toMatchObject({ id: info.id, cwd: config.home });
    expect((await call("GET", `/v1/terminals/trm_missing?ticket=${ticket}`, null)).status).toBe(404);
    const socket = await WsClient.connect(`${base.replace(/^http/, "ws")}/v1/terminals/${info.id}/stream?ticket=${ticket}`);
    socket.close();
    expect((await call("GET", `/v1/terminals/${info.id}?ticket=${ticket}`, null)).status).toBe(401);
    await call("DELETE", `/v1/terminals/${info.id}`, token);
  });
});

describe("claude terminals", () => {
  const output = (socket: WsClient) =>
    socket.messages
      .map((message) => TerminalServerMessageSchema.parse(message))
      .map((message) => (message.type === "output" ? message.data : ""))
      .join("");

  async function stream(auth: string, id: string): Promise<WsClient> {
    const { ticket } = TicketSchema.parse((await call("POST", "/v1/auth/ticket", auth)).body);
    return WsClient.connect(`${base.replace(/^http/, "ws")}/v1/terminals/${id}/stream?ticket=${ticket}`);
  }

  test("run through the user's login shell, falling back to sh for non-POSIX shells", () => {
    expect(hostClaudeArgv("/usr/bin/zsh")).toEqual(["/usr/bin/zsh", "-ilc", HOST_CLAUDE.script, "claude", "claude", HOST_CLAUDE.missing, "--append-system-prompt", HOST_CLAUDE.prompt]);
    expect(hostClaudeArgv("/opt/homebrew/bin/fish", "/x/claude").slice(0, 2)).toEqual(["/bin/sh", "-ilc"]);
    expect(hostClaudeArgv("bash", "/x/claude")[4]).toBe("/x/claude");
  });

  test("start the user's claude in the project folder with the host prompt", async () => {
    const bin = join(makeTempDir("claude-bin"), "claude");
    writeFileSync(bin, '#!/bin/sh\necho "fake-claude in $(pwd): $*"\n', { mode: 0o755 });
    await start({ claudeBin: bin });
    const folder = join(config.home, "repo");
    mkdirSync(folder, { recursive: true });
    const created = await call("POST", "/v1/terminals", token, { kind: "claude", cwd: folder, cols: 80, rows: 24 });
    expect(created.status).toBe(201);
    const info = TerminalInfoSchema.parse(created.body);
    expect(info).toMatchObject({ kind: "claude", projectId: null, cwd: folder });
    expect(info.title).toStartWith("Claude · Host · ");
    expect(info.title).toEndWith("· repo");
    const socket = await stream(token, info.id);
    await socket.waitFor(() => output(socket).replace(/\r?\n/g, "").includes(`fake-claude in ${folder}: --append-system-prompt ${HOST_CLAUDE.prompt}`), 8_000);
    await socket.closed;
  });

  test("a confidential project's claude gets the confidential prompt, no MCP servers and the guard", async () => {
    const args = hostClaudeArgs("morning-cat");
    expect(args[0]).toBe("--append-system-prompt");
    expect(args[1]).toStartWith(HOST_CLAUDE.prompt);
    expect(args[1]).toContain('Refer to it only as "morning-cat"');
    expect(args).toContain("--strict-mcp-config");
    expect(args[args.indexOf("--settings") + 1]).toContain("'guard' '--as' 'morning-cat'");
    expect(hostClaudeArgv("/bin/bash", "claude", "morning-cat").slice(6)).toEqual(args);

    const bin = join(makeTempDir("claude-bin"), "claude");
    writeFileSync(bin, '#!/bin/sh\necho "fake-claude mcp=$ENABLE_CLAUDEAI_MCP_SERVERS args=$#"\n', { mode: 0o755 });
    await start({ claudeBin: bin });
    const shell = await call("POST", "/v1/terminals", token, { kind: "shell", confidential: "morning-cat", cols: 80, rows: 24 });
    expect(shell.status).toBe(400);
    const created = await call("POST", "/v1/terminals", token, { kind: "claude", cwd: config.home, confidential: "morning-cat", cols: 80, rows: 24 });
    expect(created.status).toBe(201);
    const socket = await stream(token, TerminalInfoSchema.parse(created.body).id);
    await socket.waitFor(() => output(socket).includes(`fake-claude mcp=false args=${args.length}`), 8_000);
    await socket.closed;
  });

  test("tell the user when claude is not installed", async () => {
    await start({ claudeBin: "tesseract-no-such-claude" });
    const info = TerminalInfoSchema.parse((await call("POST", "/v1/terminals", token, { kind: "claude", cwd: config.home, cols: 200, rows: 24 })).body);
    const socket = await stream(token, info.id);
    await socket.waitFor(() => output(socket).includes("Claude Code isn't installed on this computer"), 8_000);
    await socket.waitFor(() => socket.messages.some((message) => TerminalServerMessageSchema.parse(message).type === "exit"), 8_000);
    const exit = socket.messages.map((message) => TerminalServerMessageSchema.parse(message)).find((message) => message.type === "exit");
    expect(exit).toEqual({ type: "exit", code: 127 });
  });
});

describe("host CLI", () => {
  const capture = () => {
    const out: string[] = [];
    const err: string[] = [];
    const output: Output = { out: (text) => out.push(text), err: (text) => err.push(text) };
    return { out, err, output };
  };

  test("pair and token", async () => {
    const dir = makeTempDir("host-cli");
    const env = { HOME: dir, TESSERACT_HOST_SHELL_DIR: join(dir, "s"), TESSERACT_HOST_SHELL_BIND: "100.101.102.103" };
    const cli = new HostStateStore(join(dir, "s"), join(dir, "s", "state.json"));

    const paired = capture();
    expect(await runCli(["host", "pair", "--json"], { env, output: paired.output })).toBe(0);
    const { link } = JSON.parse(paired.out[0] ?? "{}") as { link: string };
    const parsed = parsePairingLink(link, "host");
    expect(parsed.ok && parsed.value.url).toBe("http://100.101.102.103:7701");
    expect(parsed.ok && parsed.value.token).toBe(cli.read().token ?? "");

    const publicEnv = { ...env, TESSERACT_HOST_SHELL_BIND: "127.0.0.1", TESSERACT_HOST_SHELL_PUBLIC_URL: "http://pc-host.tesseract.internal:7701" };
    const served = capture();
    expect(await runCli(["host", "pair", "--json"], { env: publicEnv, output: served.output })).toBe(0);
    const servedJson = JSON.parse(served.out[0] ?? "{}") as { link: string; url: string; localUrl?: string };
    expect(servedJson.url).toBe("http://pc-host.tesseract.internal:7701");
    expect(servedJson.localUrl).toBe("http://127.0.0.1:7701");
    const servedLink = parsePairingLink(servedJson.link, "host");
    expect(servedLink.ok && servedLink.value.url).toBe("http://pc-host.tesseract.internal:7701");
    expect((JSON.parse(paired.out[0] ?? "{}") as { localUrl?: string }).localUrl).toBeUndefined();

    const before = cli.read().token;
    const printed = capture();
    expect(await runCli(["host", "token"], { env, output: printed.output })).toBe(0);
    expect(printed.out).toEqual([before ?? ""]);
    expect(await runCli(["host", "token", "--rotate"], { env, output: capture().output })).toBe(0);
    expect(cli.read().token).not.toBe(before);

    const unknown = capture();
    expect(await runCli(["host", "nope"], { env, output: unknown.output })).toBe(2);
    expect(await runCli(["host", "pin"], { env, output: unknown.output })).toBe(2);
    expect(await runCli(["host", "serve", "--bind", "0.0.0.0"], { env, output: unknown.output })).toBe(2);
  });
});

describe("host android link CLI", () => {
  const capture = () => {
    const out: string[] = [];
    const err: string[] = [];
    const output: Output = { out: (text) => out.push(text), err: (text) => err.push(text) };
    return { out, err, output };
  };
  const setup = () => {
    const dir = makeTempDir("host-android-cli");
    const env = { HOME: dir, TESSERACT_HOST_SHELL_DIR: join(dir, "s"), TESSERACT_HOST_SHELL_BIND: "127.0.0.1" };
    return { env, store: new HostStateStore(join(dir, "s"), join(dir, "s", "state.json")) };
  };
  const LINK = buildPairingLink({ url: "https://mac.tail0000.ts.net:8444", token: "a".repeat(43), name: "mac (host)" });

  test("links to the controller of a pairing link after checking it answers", async () => {
    const { env, store } = setup();
    const asked: string[] = [];
    const io = capture();
    const code = await androidCli(["link", LINK, "--json"], { env, output: io.output, readStdin: async () => "" }, {
      requestTicket: async (link) => {
        asked.push(link.sandboxUrl);
        return "ticket";
      },
    });
    expect(code).toBe(0);
    expect(asked).toEqual(["https://mac.tail0000.ts.net:8444"]);
    expect(JSON.parse(io.out[0] ?? "{}")).toEqual({ linked: true, sandboxUrl: "https://mac.tail0000.ts.net:8444", reachable: true });
    expect(store.read().androidLink).toEqual({ sandboxUrl: "https://mac.tail0000.ts.net:8444", token: "a".repeat(43) });

    const status = capture();
    expect(await runCli(["host", "android", "status", "--json"], { env, output: status.output })).toBe(0);
    expect(JSON.parse(status.out[0] ?? "{}")).toEqual({ linked: true, sandboxUrl: "https://mac.tail0000.ts.net:8444" });
    expect(await runCli(["host", "android", "unlink"], { env, output: capture().output })).toBe(0);
    expect(store.read().androidLink).toBeNull();
  });

  test("keeps the link of a controller that does not answer, with a warning", async () => {
    const { env, store } = setup();
    const io = capture();
    expect(await runCli(["host", "android", "link", "http://127.0.0.1:9/", "--token", "tok"], { env, output: io.output })).toBe(0);
    expect(io.err.join("\n")).toContain("did not answer");
    expect(store.read().androidLink).toEqual({ sandboxUrl: "http://127.0.0.1:9", token: "tok" });
  });

  test("rejects a URL without a token, a token next to a link and bad links", async () => {
    expect(() => androidLinkTarget("https://mac.example:8444", undefined)).toThrow("--token");
    expect(() => androidLinkTarget(LINK, "tok")).toThrow("already carries one");
    expect(() => androidLinkTarget("tesseract://pair?url=x", undefined)).toThrow("Invalid pairing link");
    expect(() => androidLinkTarget("ftp://mac.example", "tok")).toThrow();
    expect(() => androidLinkTarget("https://user:pw@mac.example", "tok")).toThrow("credentials");
    const { env } = setup();
    expect(await runCli(["host", "android"], { env, output: capture().output })).toBe(2);
    expect(await runCli(["host", "android", "link"], { env, output: capture().output })).toBe(2);
  });
});

describe("host workspace access", () => {
  test("needs the host token and answers 404 until the workspace is set up", async () => {
    await start();
    expect((await call("GET", "/v1/host/workspace", null)).status).toBe(401);
    const missing = await call("GET", "/v1/host/workspace", token);
    expect(missing.status).toBe(404);
  });

  test("returns the workspace URL, token and linked repositories", async () => {
    const access: HostWorkspaceAccess = { url: "http://100.64.0.5:7702", token: "ws-token", name: "pc (host)", projects: [{ id: "app", path: "/home/me/app" }] };
    await start({ workspace: () => access });
    const result = await call("GET", "/v1/host/workspace", token);
    expect(result.status).toBe(200);
    expect(HostWorkspaceAccessSchema.parse(result.body)).toEqual(access);
  });

  test("reports a broken workspace as unavailable", async () => {
    await start({
      workspace: () => {
        throw new Error("no tailscale");
      },
    });
    const result = await call("GET", "/v1/host/workspace", token);
    expect(result.status).toBe(503);
    expect(result.body.error.message).toContain("no tailscale");
  });
});
