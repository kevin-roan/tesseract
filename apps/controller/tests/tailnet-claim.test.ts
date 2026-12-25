import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { chmodSync } from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import type { Server } from "bun";
import {
  ClaimResponseSchema,
  ControllerDeviceListSchema,
  describeServiceHealth,
  TicketSchema,
  type ClaimResponse,
} from "@tesseract/protocol";
import { parseClaimBody, tailnetAccountId } from "../src/auth/device-claims";
import { LocalApiTailnetIdentity, tailnetCallerFromWhois, tailnetSelfFromStatus } from "../src/auth/tailnet-identity";
import { systemTailscaleCli } from "../src/core/tailscale-cli";
import { ConfigError, loadConfig, tailnetClaimConfig } from "../src/config";
import { HttpError } from "../src/core/errors";
import { silentLogger } from "../src/core/logger";
import { loadHostConfig } from "../src/host/config";
import { startHostShell, type HostShell } from "../src/host/server";
import { HostStateStore } from "../src/host/state";
import { IdentityService, tailscaleCliFetch, type TailscaleFetch } from "../src/services/identity";
import { makeTempDir, removeTempDirs, startTestController, TEST_TOKEN, WsClient, type TestController, type TestEnv } from "./helpers";

const OWNER = { ID: 111, LoginName: "owner@example.com", DisplayName: "Owner" };
const STRANGER = { ID: 333, LoginName: "stranger@example.com", DisplayName: "Stranger" };
const TAGGED = { ID: 444, LoginName: "tagged-devices", DisplayName: "tagged-devices" };

const status = (self: Record<string, unknown> = {}) => ({
  MagicDNSSuffix: "tail1234.ts.net",
  Self: { ID: "nSelf", HostName: "workstation", DNSName: "workstation.tail1234.ts.net.", UserID: 111, ...self },
  User: { "111": OWNER, "333": STRANGER, "444": TAGGED },
});

const whois = (node: Record<string, unknown> = {}, profile: Record<string, unknown> = OWNER) => ({
  Node: { ID: 5, StableID: "nPhone", Name: "pixel.tail1234.ts.net.", Hostinfo: { Hostname: "pixel", OS: "android" }, ...node },
  UserProfile: profile,
});

type Reply = { status: number; body: any };

/** A tailscaled LocalAPI: `statusBody`/`whoisBody` null answer 404 (unknown peer) or 502 (down). */
class FakeLocalApi {
  statusBody: unknown = status();
  whoisBody: unknown = whois();
  readonly whoisAddrs: string[] = [];

  readonly fetch: TailscaleFetch = async (path) => this.answer(new URL(path, "http://local-tailscaled.sock"));

  answer(url: URL): Response {
    if (url.pathname === "/localapi/v0/status") return this.statusBody === null ? new Response("down", { status: 502 }) : Response.json(this.statusBody);
    if (url.pathname === "/localapi/v0/whois") {
      this.whoisAddrs.push(url.searchParams.get("addr") ?? "");
      return this.whoisBody === null ? new Response("no match for IP:port", { status: 404 }) : Response.json(this.whoisBody);
    }
    return new Response("not found", { status: 404 });
  }
}

let controller: TestController | null = null;
let host: HostShell | null = null;
let socketServer: Server<undefined> | null = null;

afterEach(async () => {
  await controller?.stop();
  controller = null;
  await host?.stop();
  host = null;
  await socketServer?.stop(true);
  socketServer = null;
});

afterAll(() => removeTempDirs());

async function send(base: string, method: string, path: string, token: string | null, body?: string): Promise<Reply> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${base}${path}`, { method, headers, body });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

const claim = (base: string, body = "") => send(base, "POST", "/v1/auth/claim", null, body);

async function claimOk(base: string, body = ""): Promise<ClaimResponse> {
  const reply = await claim(base, body);
  expect(reply).toMatchObject({ status: 200 });
  return ClaimResponseSchema.parse(reply.body);
}

const errorCode = (reply: Reply) => ({ status: reply.status, code: reply.body?.error?.code });

async function startSandbox(api: FakeLocalApi, options: { env?: TestEnv; workspace?: string; now?: () => number } = {}): Promise<TestController> {
  controller = await startTestController({
    env: options.env,
    workspace: options.workspace,
    controller: { claims: { tailnetFetch: api.fetch, now: options.now } },
  });
  return controller;
}

describe("tailnet identity parsing", () => {
  test("the owner is the Self user; tagged or signed-out nodes have none", () => {
    expect(tailnetSelfFromStatus(status())).toEqual({ nodeId: "nSelf", owner: "owner@example.com" });
    expect(tailnetSelfFromStatus(status({ Tags: ["tag:server"], UserID: 444 }))).toEqual({ nodeId: "nSelf", owner: null });
    expect(tailnetSelfFromStatus(status({ UserID: 444 }))?.owner).toBeNull();
    expect(tailnetSelfFromStatus(status({ UserID: 0 }))?.owner).toBeNull();
    expect(tailnetSelfFromStatus({ BackendState: "NeedsLogin" })).toEqual({ nodeId: null, owner: null });
    expect(tailnetSelfFromStatus(null)).toBeNull();
  });

  test("whois yields the caller's node, user and tags", () => {
    expect(tailnetCallerFromWhois(whois())).toEqual({ nodeId: "nPhone", hostName: "pixel", loginName: "owner@example.com", tags: [] });
    expect(tailnetCallerFromWhois(whois({ Tags: ["tag:ci"] }, TAGGED))).toEqual({ nodeId: "nPhone", hostName: "pixel", loginName: null, tags: ["tag:ci"] });
    expect(tailnetCallerFromWhois(whois({ Hostinfo: {}, ComputedName: "" }))?.hostName).toBe("pixel");
    expect(tailnetCallerFromWhois({ UserProfile: OWNER })).toBeNull();
  });

  test("claim bodies: empty or { mode: tailnet } is a tailnet claim", () => {
    for (const body of ["", "  ", "{}", '{"mode":"tailnet"}']) expect(parseClaimBody(body)).toEqual({ mode: "tailnet" });
    expect(parseClaimBody('{"assertion":"a.b.c"}')).toEqual({ mode: "assertion", assertion: "a.b.c" });
    for (const body of ["nope", '{"mode":"other"}', '{"assertion":""}', "x".repeat(17 * 1024)]) {
      expect(() => parseClaimBody(body)).toThrow(HttpError);
    }
  });

  test("config: the embedded node's whois socket wins; TESSERACT_TAILNET_AUTOPAIR=0 turns pairing off", () => {
    expect(tailnetClaimConfig({}, "/run/ts.sock")).toEqual({ socket: "/run/ts.sock", autopair: true, cli: null, whoisSocket: null });
    expect(tailnetClaimConfig({ TESSERACT_TAILSCALE_SOCKET: "/a.sock", TESSERACT_TAILNET_WHOIS_SOCKET: "/b.sock" }, "/run/ts.sock")).toEqual({
      socket: "/b.sock",
      autopair: true,
      cli: null,
      whoisSocket: "/b.sock",
    });
    expect(tailnetClaimConfig({ TESSERACT_TAILNET_AUTOPAIR: "0" }, "/run/ts.sock").autopair).toBe(false);
    expect(tailnetClaimConfig({ TESSERACT_TAILNET_AUTOPAIR: "1" }, "/run/ts.sock").autopair).toBe(true);
    expect(() => tailnetClaimConfig({ TESSERACT_TAILNET_WHOIS_SOCKET: "relative.sock" }, "/run/ts.sock")).toThrow(ConfigError);
  });

  test("config: the system Tailscale CLI (macOS app, Windows) answers only without a socket", () => {
    const cli = "/Applications/Tailscale.app/Contents/MacOS/Tailscale";
    expect(tailnetClaimConfig({}, "/run/ts.sock", cli).cli).toBe(cli);
    expect(tailnetClaimConfig({ TESSERACT_TAILNET_WHOIS_SOCKET: "/b.sock" }, "/run/ts.sock", cli).cli).toBeNull();
    expect(tailnetClaimConfig({ TESSERACT_TAILSCALE_SOCKET: "/a.sock" }, "/run/ts.sock", cli).cli).toBeNull();
    expect(systemTailscaleCli({ PATH: "" }, "darwin", (path) => path === cli)).toBe(cli);
    expect(systemTailscaleCli({ PATH: "" }, "linux", () => true)).toBeNull();
    expect(systemTailscaleCli({ PATH: "" }, "win32", () => false)).toBeNull();
  });

  test("the Tailscale CLI stands in for the LocalAPI status and whois reads", async () => {
    const calls: string[][] = [];
    const replies: Record<string, { ok: boolean; stdout: string }> = {
      status: { ok: true, stdout: JSON.stringify(status()) },
      whois: { ok: true, stdout: JSON.stringify(whois()) },
    };
    const fetch = tailscaleCliFetch("/bin/tailscale", async (argv) => {
      calls.push(argv);
      return replies[argv[1] ?? ""] ?? { ok: false, stdout: "" };
    });
    const identity = new LocalApiTailnetIdentity(fetch, silentLogger);
    expect(await identity.self()).toEqual({ nodeId: "nSelf", owner: "owner@example.com" });
    expect(await identity.whois({ address: "::ffff:100.101.1.2", port: 41000 })).toMatchObject({ nodeId: "nPhone", loginName: "owner@example.com" });
    expect(calls).toEqual([
      ["/bin/tailscale", "status", "--json"],
      ["/bin/tailscale", "whois", "--json", "100.101.1.2:41000"],
    ]);
    replies.whois = { ok: false, stdout: "" };
    expect(await identity.whois({ address: "100.101.1.3", port: 1 })).toBeNull();
    expect((await fetch("/localapi/v0/whois?addr=--help", AbortSignal.timeout(1000))).status).toBe(404);
    expect((await fetch("/localapi/v0/files/", AbortSignal.timeout(1000))).status).toBe(404);
    expect(calls).toHaveLength(3);
  });

  test("serve headers are not trusted behind the embedded node's proxies", async () => {
    const api = new FakeLocalApi();
    const config = loadConfig({
      TESSERACT_WORKSPACE: makeTempDir("identity-ws"),
      TESSERACT_TOKEN: TEST_TOKEN,
      TESSERACT_TAILNET_WHOIS_SOCKET: "/run/whois.sock",
    });
    expect(config.tailscaleSocket).toBe("/run/whois.sock");
    const identity = await new IdentityService(config, silentLogger, { fetch: api.fetch }).identity({
      headers: new Headers({ "Tailscale-User-Login": "forged@example.com" }),
      remote: { address: "127.0.0.1", port: 50000 },
    });
    expect(identity.tailscale.source).toBe("localapi");
    expect(identity.tailscale.viewer?.loginName).toBe("owner@example.com");
  });
});

describe("sandbox tailnet claim", () => {
  test("a device of the same user gets a token that works for REST, tickets and WebSockets", async () => {
    const api = new FakeLocalApi();
    const t = await startSandbox(api);
    const claimed = await claimOk(t.baseUrl);
    expect(claimed.name).toBe("test-sandbox");
    expect(api.whoisAddrs.at(-1)).toMatch(/^127\.0\.0\.1:\d+$/);

    expect((await send(t.baseUrl, "GET", "/v1/projects", claimed.token)).status).toBe(200);
    const ticket = await send(t.baseUrl, "POST", "/v1/auth/ticket", claimed.token);
    expect(ticket.status).toBe(200);
    const socket = await WsClient.connect(`${t.wsBase}/v1/events?ticket=${encodeURIComponent(TicketSchema.parse(ticket.body).ticket)}`);
    socket.close();

    const { body } = await t.json<unknown>("GET", "/v1/auth/devices");
    expect(ControllerDeviceListSchema.parse(body).devices).toEqual([
      expect.objectContaining({ id: claimed.deviceId, name: "pixel", accountId: tailnetAccountId("owner@example.com"), service: "sandbox" }),
    ]);
  });

  test("{ mode: tailnet } works like an empty body, and a new claim replaces the device's token", async () => {
    const api = new FakeLocalApi();
    const t = await startSandbox(api);
    const first = await claimOk(t.baseUrl, '{"mode":"tailnet"}');
    const second = await claimOk(t.baseUrl);
    api.whoisBody = whois({ StableID: "nTablet", Hostinfo: { Hostname: "tablet" } });
    const other = await claimOk(t.baseUrl, "{}");
    expect((await send(t.baseUrl, "GET", "/v1/projects", first.token)).status).toBe(401);
    expect((await send(t.baseUrl, "GET", "/v1/projects", second.token)).status).toBe(200);
    expect((await send(t.baseUrl, "GET", "/v1/projects", other.token)).status).toBe(200);
    const { body } = await t.json<unknown>("GET", "/v1/auth/devices");
    expect(ControllerDeviceListSchema.parse(body).devices.map((device) => device.id).sort()).toEqual([second.deviceId, other.deviceId].sort());
  });

  test("rejects other users, tagged devices, itself and unknown callers", async () => {
    const api = new FakeLocalApi();
    const t = await startSandbox(api);
    const cases: Array<[string, unknown]> = [
      ["other user", whois({}, STRANGER)],
      ["tagged node", whois({ Tags: ["tag:ci"] }, TAGGED)],
      ["tags with a user profile", whois({ Tags: ["tag:ci"] })],
      ["the controller itself", whois({ StableID: "nSelf" })],
      ["unknown caller", null],
    ];
    for (const [label, body] of cases) {
      api.whoisBody = body;
      expect({ label, ...errorCode(await claim(t.baseUrl)) }).toEqual({ label, status: 403, code: "wrong_account" });
    }
    const { body } = await t.json<unknown>("GET", "/v1/auth/devices");
    expect(ControllerDeviceListSchema.parse(body).devices).toHaveLength(0);
  });

  test("refuses when the controller's own node is tagged", async () => {
    const api = new FakeLocalApi();
    api.statusBody = status({ Tags: ["tag:server"], UserID: 444 });
    const t = await startSandbox(api);
    expect(errorCode(await claim(t.baseUrl))).toEqual({ status: 403, code: "wrong_account" });
  });

  test("is disabled while the LocalAPI is unreachable", async () => {
    const api = new FakeLocalApi();
    api.statusBody = null;
    const t = await startSandbox(api);
    expect(errorCode(await claim(t.baseUrl))).toEqual({ status: 404, code: "claim_disabled" });
  });

  test("is disabled without a LocalAPI socket", async () => {
    controller = await startTestController();
    expect(errorCode(await claim(controller.baseUrl))).toEqual({ status: 404, code: "claim_disabled" });
  });

  test("TESSERACT_TAILNET_AUTOPAIR=0 turns it off", async () => {
    const t = await startSandbox(new FakeLocalApi(), { env: { TESSERACT_TAILNET_AUTOPAIR: "0" } });
    expect(errorCode(await claim(t.baseUrl))).toEqual({ status: 404, code: "claim_disabled" });
  });

  test("rate limits claims per remote address", async () => {
    const api = new FakeLocalApi();
    api.whoisBody = whois({}, STRANGER);
    const t = await startSandbox(api);
    const codes: number[] = [];
    for (let attempt = 0; attempt < 10; attempt += 1) codes.push((await claim(t.baseUrl)).status);
    expect(codes.every((code) => code === 403)).toBe(true);
    api.whoisBody = whois();
    expect(errorCode(await claim(t.baseUrl))).toEqual({ status: 429, code: "rate_limited" });
  });

  test("tokens stop working once another user owns the node, and survive a restart while the LocalAPI is down", async () => {
    let clock = Date.now();
    const api = new FakeLocalApi();
    const first = await startSandbox(api, { now: () => clock });
    const claimed = await claimOk(first.baseUrl);
    const workspace = first.workspace;
    await first.stop();

    api.statusBody = null;
    const second = await startSandbox(api, { workspace, now: () => clock });
    expect((await send(second.baseUrl, "GET", "/v1/projects", claimed.token)).status).toBe(200);

    api.statusBody = status({ UserID: 333 });
    clock += 61_000;
    await send(second.baseUrl, "GET", "/v1/projects", claimed.token);
    await Bun.sleep(20);
    expect((await send(second.baseUrl, "GET", "/v1/projects", claimed.token)).status).toBe(401);
  });

  test("pushes end for a revoked phone and once another user owns the node", async () => {
    let clock = Date.now();
    const api = new FakeLocalApi();
    const sent: string[][] = [];
    controller = await startTestController({
      env: { TESSERACT_PUSH_URL: "https://push.test/send" },
      controller: {
        claims: { tailnetFetch: api.fetch, now: () => clock },
        push: {
          fetch: async (_url, init) => {
            const messages = JSON.parse(String(init.body)) as { to: string }[];
            sent.push(messages.map((message) => message.to).sort());
            return Response.json({ data: messages.map(() => ({ status: "ok" })) });
          },
        },
      },
    });
    const t = controller;
    const { inbox, push } = t.controller.services;
    const register = async (token: string, name: string) => {
      const body = JSON.stringify({ token: `ExponentPushToken[${name}]`, platform: "ios", deviceId: name });
      expect((await send(t.baseUrl, "POST", "/v1/push/devices", token, body)).status).toBe(200);
    };
    const notify = async (title: string) => {
      const count = sent.length;
      inbox.add({ kind: "completed", title, body: "" });
      await Bun.sleep(30);
      return sent.slice(count).flat();
    };

    const phone = await claimOk(t.baseUrl);
    api.whoisBody = whois({ StableID: "nTablet", Hostinfo: { Hostname: "tablet" } });
    const tablet = await claimOk(t.baseUrl);
    await register(phone.token, "phone");
    await register(tablet.token, "tablet");
    await register(TEST_TOKEN, "main");
    expect(await notify("all")).toEqual(["ExponentPushToken[main]", "ExponentPushToken[phone]", "ExponentPushToken[tablet]"]);

    expect((await send(t.baseUrl, "DELETE", `/v1/auth/devices/${tablet.deviceId}`, TEST_TOKEN)).status).toBe(204);
    expect(await notify("revoked")).toEqual(["ExponentPushToken[main]", "ExponentPushToken[phone]"]);

    api.statusBody = status({ UserID: 333 });
    clock += 61_000;
    expect(await notify("other owner")).toEqual(["ExponentPushToken[main]"]);
    expect(push.list().map((device) => device.deviceId)).toEqual(["main"]);
  });

  test("health names the service so phones can recognise it", async () => {
    const t = await startSandbox(new FakeLocalApi());
    const health = (await send(t.baseUrl, "GET", "/v1/health", null)).body;
    expect(health).toMatchObject({ service: "sandbox", name: "test-sandbox" });
    expect(describeServiceHealth(health)).toMatchObject({ service: "sandbox", name: "test-sandbox" });
  });
});

describe("host workspace tailnet claim", () => {
  test("issues a host-workspace token and reports the service in health", async () => {
    const api = new FakeLocalApi();
    controller = await startTestController({
      env: { TESSERACT_RUNTIME: "host" },
      controller: { claims: { tailnetFetch: api.fetch } },
      config: (config) => void (config.projectsRoot = makeTempDir("projects-root")),
    });
    const claimed = await claimOk(controller.baseUrl);
    expect(claimed.name).toBe("test-sandbox (host)");
    expect((await send(controller.baseUrl, "GET", "/v1/projects", claimed.token)).status).toBe(200);
    const { body } = await controller.json<unknown>("GET", "/v1/auth/devices");
    expect(ControllerDeviceListSchema.parse(body).devices[0]?.service).toBe("host-workspace");
    expect((await send(controller.baseUrl, "GET", "/v1/health", null)).body).toMatchObject({ service: "host-workspace", name: "test-sandbox (host)" });
  });
});

describe("host shell tailnet claim", () => {
  async function startHost(api: FakeLocalApi, env: TestEnv = {}): Promise<{ base: string; hostToken: string }> {
    const dir = makeTempDir("host-tailnet");
    const socket = join(dir, "whois.sock");
    socketServer = Bun.serve({ unix: socket, fetch: (request) => api.answer(new URL(request.url)) });
    const config = {
      ...loadHostConfig({ HOME: dir, TESSERACT_HOST_SHELL_DIR: join(dir, "state"), SHELL: "/bin/sh", TESSERACT_TAILNET_WHOIS_SOCKET: socket, ...env }, { bind: "127.0.0.1", port: "0" }),
      shell: ["/bin/sh"],
    };
    expect(config.tailnet.socket).toBe(socket);
    const store = new HostStateStore(config.stateDir, config.stateFile);
    host = startHostShell(config, { logger: silentLogger, localLink: null, stopGraceMs: 500, workspace: () => null });
    return { base: host.url.href.replace(/\/$/, ""), hostToken: store.ensureToken() };
  }

  test("pairs through the embedded node's whois socket", async () => {
    const api = new FakeLocalApi();
    const { base, hostToken } = await startHost(api);
    const claimed = await claimOk(base);
    expect(claimed.name).toBe(hostname());
    expect(api.whoisAddrs.at(-1)).toMatch(/^127\.0\.0\.1:\d+$/);
    expect((await send(base, "GET", "/v1/terminals", claimed.token)).status).toBe(200);
    const listed = await send(base, "GET", "/v1/auth/devices", hostToken);
    expect(ControllerDeviceListSchema.parse(listed.body).devices).toEqual([
      expect.objectContaining({ name: "pixel", accountId: tailnetAccountId("owner@example.com"), service: "host-shell" }),
    ]);
    expect((await send(base, "GET", "/v1/health", null)).body).toMatchObject({ service: "host-shell", name: hostname() });
  });

  test("pairs through the system Tailscale CLI where tailscaled has no socket (macOS app, Windows)", async () => {
    const dir = makeTempDir("host-tailnet-cli");
    const cli = join(dir, "tailscale");
    await Bun.write(
      cli,
      `#!/bin/sh\nif [ "$1" = status ]; then echo '${JSON.stringify(status())}'; exit 0; fi\nif [ "$1" = whois ]; then echo '${JSON.stringify(whois())}'; exit 0; fi\nexit 1\n`,
    );
    chmodSync(cli, 0o755);
    const loaded = loadHostConfig({ HOME: dir, TESSERACT_HOST_SHELL_DIR: join(dir, "state"), SHELL: "/bin/sh" }, { bind: "127.0.0.1", port: "0" });
    const config = { ...loaded, shell: ["/bin/sh"], tailnet: { ...loaded.tailnet, socket: join(dir, "missing.sock"), cli } };
    host = startHostShell(config, { logger: silentLogger, localLink: null, stopGraceMs: 500, workspace: () => null });
    const claimed = await claimOk(host.url.href.replace(/\/$/, ""));
    expect(claimed.name).toBe(hostname());
  });

  test("rejects another user and is off with TESSERACT_TAILNET_AUTOPAIR=0", async () => {
    const api = new FakeLocalApi();
    api.whoisBody = whois({}, STRANGER);
    const { base } = await startHost(api);
    expect(errorCode(await claim(base))).toEqual({ status: 403, code: "wrong_account" });
    await host?.stop();
    await socketServer?.stop(true);
    const off = await startHost(new FakeLocalApi(), { TESSERACT_TAILNET_AUTOPAIR: "0" });
    expect(errorCode(await claim(off.base))).toEqual({ status: 404, code: "claim_disabled" });
  });
});
