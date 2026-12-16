import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { hostname } from "node:os";
import { join } from "node:path";
import {
  accountKeyFromPublicKey,
  ClaimResponseSchema,
  ControllerDeviceListSchema,
  createClaimAssertionPayload,
  generateClaimSigningKey,
  HostSessionSchema,
  signClaimAssertion,
  TicketSchema,
  type AccountKeys,
  type ClaimPayloadInput,
  type ClaimResponse,
  type ClaimSigningKey,
} from "@tesseract/protocol";
import { silentLogger } from "../src/core/logger";
import { loadHostConfig } from "../src/host/config";
import { startHostShell, type HostShell } from "../src/host/server";
import { HostStateStore } from "../src/host/state";
import { makeTempDir, removeTempDirs, startTestController, WsClient, type TestController, type TestEnv } from "./helpers";

const ACCOUNT_ID = "acc_owner";
const ACCOUNT_URL = "https://account.example.test";
const SANDBOX_HOSTNAME = "My-Sandbox";
const HOST_HOSTNAME = "kevins-laptop";
const PIN = "482913";

type Reply = { status: number; body: any };

let key: ClaimSigningKey;
let otherKey: ClaimSigningKey;
let keys: AccountKeys;
let controller: TestController | null = null;
let host: HostShell | null = null;

beforeAll(async () => {
  key = await generateClaimSigningKey();
  otherKey = await generateClaimSigningKey();
  keys = { keys: [await accountKeyFromPublicKey(key.publicKey)] };
});

afterEach(async () => {
  await controller?.stop();
  controller = null;
  await host?.stop();
  host = null;
});

afterAll(() => removeTempDirs());

const accountEnv = (extra: TestEnv = {}): TestEnv => ({
  TESSERACT_ACCOUNT_ID: ACCOUNT_ID,
  TESSERACT_ACCOUNT_URL: ACCOUNT_URL,
  TESSERACT_ACCOUNT_KEYS: JSON.stringify(keys),
  TESSERACT_HOSTNAME: SANDBOX_HOSTNAME,
  ...extra,
});

async function assertion(overrides: Partial<ClaimPayloadInput> = {}, signer: ClaimSigningKey = key): Promise<string> {
  const payload = createClaimAssertionPayload({ iss: ACCOUNT_URL, sub: ACCOUNT_ID, aud: `${SANDBOX_HOSTNAME}.tesseract.internal`, svc: "sandbox", cnm: "Kevin's iPhone", ...overrides });
  return signClaimAssertion(signer.privateKey, signer.kid, payload);
}

async function send(base: string, method: string, path: string, token: string | null, body?: unknown): Promise<Reply> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${base}${path}`, { method, headers, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

async function startSandbox(env: TestEnv = accountEnv(), options: Parameters<typeof startTestController>[0] = {}): Promise<TestController> {
  controller = await startTestController({ env, ...options });
  return controller;
}

const claim = (t: TestController, token: string) => send(t.baseUrl, "POST", "/v1/auth/claim", null, { assertion: token });

async function claimOk(t: TestController, token: string): Promise<ClaimResponse> {
  const reply = await claim(t, token);
  expect(reply.status).toBe(200);
  return ClaimResponseSchema.parse(reply.body);
}

describe("sandbox controller claim", () => {
  test("a valid assertion yields a device token that works for REST, tickets and WebSockets", async () => {
    const t = await startSandbox();
    const claimed = await claimOk(t, await assertion());
    expect(claimed.name).toBe("test-sandbox");
    expect(claimed.token).not.toBe(t.controller.services.token);

    expect((await send(t.baseUrl, "GET", "/v1/projects", claimed.token)).status).toBe(200);
    const ticket = await send(t.baseUrl, "POST", "/v1/auth/ticket", claimed.token);
    expect(ticket.status).toBe(200);
    const socket = await WsClient.connect(`${t.wsBase}/v1/events?ticket=${encodeURIComponent(TicketSchema.parse(ticket.body).ticket)}`);
    socket.close();

    const { body } = await t.json<unknown>("GET", "/v1/auth/devices");
    const list = ControllerDeviceListSchema.parse(body);
    expect(list.devices).toHaveLength(1);
    expect(list.devices[0]).toMatchObject({ id: claimed.deviceId, name: "Kevin's iPhone", accountId: ACCOUNT_ID, service: "sandbox" });
    expect(list.devices[0]?.lastUsedAt).not.toBeNull();
    expect(JSON.stringify(body)).not.toContain(claimed.token);
  });

  test("the claim route needs no bearer, but other routes still reject unknown tokens", async () => {
    const t = await startSandbox();
    expect((await send(t.baseUrl, "GET", "/v1/projects", "not-a-device-token")).status).toBe(401);
    expect((await send(t.baseUrl, "GET", "/v1/auth/devices", null)).status).toBe(401);
  });

  test("rejects each kind of bad assertion with its code", async () => {
    const t = await startSandbox();
    const past = Date.now() - 10 * 60_000;
    const cases: Array<[string, Promise<string> | string, number, string]> = [
      ["malformed", "not.a.jws", 401, "invalid_assertion"],
      ["unknown key", assertion({}, otherKey), 401, "invalid_assertion"],
      ["expired", assertion({ now: past }), 401, "invalid_assertion"],
      ["lifetime over 300 s", assertion({ ttlSeconds: 301 }), 401, "invalid_assertion"],
      ["other issuer", assertion({ iss: "https://evil.example.test" }), 401, "invalid_assertion"],
      ["other account", assertion({ sub: "acc_someone_else" }), 403, "wrong_account"],
      ["other device", assertion({ aud: "another-sandbox" }), 403, "wrong_audience"],
      ["other service", assertion({ svc: "host-shell" }), 403, "wrong_audience"],
    ];
    for (const [label, token, status, code] of cases) {
      const reply = await claim(t, await token);
      expect({ label, status: reply.status, code: reply.body?.error?.code }).toEqual({ label, status, code });
    }
    expect((await claim(t, "")).status).toBe(400);
    const { body } = await t.json<unknown>("GET", "/v1/auth/devices");
    expect(ControllerDeviceListSchema.parse(body).devices).toHaveLength(0);
  });

  test("a tampered signature is rejected", async () => {
    const t = await startSandbox();
    const token = await assertion();
    const [header, payload, signature = ""] = token.split(".");
    const flipped = `${signature.startsWith("A") ? "B" : "A"}${signature.slice(1)}`;
    const reply = await claim(t, `${header}.${payload}.${flipped}`);
    expect(reply.status).toBe(401);
    expect(reply.body.error.code).toBe("invalid_assertion");
  });

  test("an assertion works only once", async () => {
    const t = await startSandbox();
    const token = await assertion();
    await claimOk(t, token);
    const replay = await claim(t, token);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe("assertion_replayed");
  });

  test("used jtis survive a restart", async () => {
    const first = await startSandbox();
    const workspace = first.workspace;
    const token = await assertion();
    await claimOk(first, token);
    await first.stop();
    controller = null;
    const second = await startSandbox(accountEnv(), { workspace });
    expect((await claim(second, token)).body.error.code).toBe("assertion_replayed");
  });

  test("claim is disabled without an owner account", async () => {
    const t = await startSandbox({});
    const reply = await claim(t, await assertion());
    expect(reply.status).toBe(404);
    expect(reply.body.error.code).toBe("claim_disabled");
  });

  test("claim is disabled without an issuer URL", async () => {
    const t = await startSandbox(accountEnv({ TESSERACT_ACCOUNT_URL: undefined }));
    expect((await claim(t, await assertion())).body.error.code).toBe("claim_disabled");
  });

  test("rate limits claims per remote address", async () => {
    const t = await startSandbox();
    const codes: number[] = [];
    for (let attempt = 0; attempt < 11; attempt += 1) codes.push((await claim(t, "x.y.z")).status);
    expect(codes.slice(0, 10).every((status) => status === 401)).toBe(true);
    const limited = await claim(t, await assertion());
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe("rate_limited");
  });

  test("listing and forgetting devices need the main token", async () => {
    const t = await startSandbox();
    const claimed = await claimOk(t, await assertion());
    const listed = await send(t.baseUrl, "GET", "/v1/auth/devices", claimed.token);
    expect(listed.status).toBe(403);
    expect((await send(t.baseUrl, "DELETE", `/v1/auth/devices/${claimed.deviceId}`, claimed.token)).status).toBe(403);

    expect((await t.request("DELETE", `/v1/auth/devices/${claimed.deviceId}`)).status).toBe(204);
    expect((await send(t.baseUrl, "GET", "/v1/projects", claimed.token)).status).toBe(401);
    expect((await t.request("DELETE", `/v1/auth/devices/${claimed.deviceId}`)).status).toBe(404);
  });

  test("a new claim for the same client replaces its token", async () => {
    const t = await startSandbox();
    const first = await claimOk(t, await assertion());
    const second = await claimOk(t, await assertion());
    const other = await claimOk(t, await assertion({ cnm: "Kevin's iPad" }));
    expect((await send(t.baseUrl, "GET", "/v1/projects", first.token)).status).toBe(401);
    expect((await send(t.baseUrl, "GET", "/v1/projects", second.token)).status).toBe(200);
    expect((await send(t.baseUrl, "GET", "/v1/projects", other.token)).status).toBe(200);
    const { body } = await t.json<unknown>("GET", "/v1/auth/devices");
    expect(ControllerDeviceListSchema.parse(body).devices.map((device) => device.id).sort()).toEqual([second.deviceId, other.deviceId].sort());
  });

  test("device tokens stop working when another account owns the controller", async () => {
    const first = await startSandbox();
    const claimed = await claimOk(first, await assertion());
    const workspace = first.workspace;
    await first.stop();
    controller = null;
    const second = await startSandbox(accountEnv({ TESSERACT_ACCOUNT_ID: "acc_new_owner" }), { workspace });
    expect((await send(second.baseUrl, "GET", "/v1/projects", claimed.token)).status).toBe(401);
  });

  test("fetches keys from the account URL when they are not pinned, and again for an unknown kid", async () => {
    let clock = Date.now();
    let served: AccountKeys = keys;
    const calls: string[] = [];
    const fetchKeys = async (input: string) => {
      calls.push(input);
      return Response.json(served);
    };
    const t = await startSandbox(accountEnv({ TESSERACT_ACCOUNT_KEYS: undefined }), { controller: { claims: { fetch: fetchKeys, now: () => clock } } });
    await claimOk(t, await assertion({ now: clock }));
    expect(calls).toEqual([`${ACCOUNT_URL}/v1/keys`]);

    served = { keys: [...keys.keys, await accountKeyFromPublicKey(otherKey.publicKey)] };
    const rotated = await claim(t, await assertion({ now: clock, cnm: "rotated" }, otherKey));
    expect(rotated.body.error.code).toBe("invalid_assertion");
    expect(calls).toHaveLength(1);

    clock += 5 * 60_000 + 1;
    await claimOk(t, await assertion({ now: clock, cnm: "rotated" }, otherKey));
    expect(calls).toHaveLength(2);
  });

  test("answers not_configured while the keys cannot be fetched", async () => {
    const fetchKeys = async () => new Response("down", { status: 502 });
    const t = await startSandbox(accountEnv({ TESSERACT_ACCOUNT_KEYS: undefined }), { controller: { claims: { fetch: fetchKeys } } });
    const reply = await claim(t, await assertion());
    expect(reply.status).toBe(503);
    expect(reply.body.error.code).toBe("not_configured");
  });

  test("rejects invalid pinned keys at startup", async () => {
    await expect(startSandbox(accountEnv({ TESSERACT_ACCOUNT_KEYS: "{nope" }))).rejects.toThrow("TESSERACT_ACCOUNT_KEYS");
  });
});

describe("host workspace claim", () => {
  test("serves the claim with svc host-workspace and the tailnet hostname", async () => {
    const t = await startSandbox(
      accountEnv({ TESSERACT_RUNTIME: "host", TESSERACT_HOSTNAME: undefined, TESSERACT_TAILNET_HOSTNAME: HOST_HOSTNAME }),
      { config: (config) => void (config.projectsRoot = makeTempDir("projects-root")) },
    );
    expect((await claim(t, await assertion({ aud: HOST_HOSTNAME }))).body.error.code).toBe("wrong_audience");
    const claimed = await claimOk(t, await assertion({ aud: HOST_HOSTNAME, svc: "host-workspace" }));
    expect(claimed.name).toBe("test-sandbox (host)");
    expect((await send(t.baseUrl, "GET", "/v1/projects", claimed.token)).status).toBe(200);
  });

  test("is disabled on the host runtime without a tailnet hostname", async () => {
    const t = await startSandbox(accountEnv({ TESSERACT_RUNTIME: "host", TESSERACT_HOSTNAME: undefined }), {
      config: (config) => void (config.projectsRoot = makeTempDir("projects-root")),
    });
    expect((await claim(t, await assertion({ svc: "host-workspace" }))).body.error.code).toBe("claim_disabled");
  });
});

describe("host shell claim", () => {
  let base = "";
  let hostToken = "";

  async function startHost(env: TestEnv = { TESSERACT_ACCOUNT_ID: ACCOUNT_ID, TESSERACT_ACCOUNT_URL: ACCOUNT_URL, TESSERACT_ACCOUNT_KEYS: JSON.stringify(keys), TESSERACT_TAILNET_HOSTNAME: HOST_HOSTNAME }): Promise<void> {
    const dir = makeTempDir("host-claim");
    const config = { ...loadHostConfig({ HOME: dir, TESSERACT_HOST_SHELL_DIR: join(dir, "state"), SHELL: "/bin/sh", ...env }, { bind: "127.0.0.1", port: "0" }), shell: ["/bin/sh"] };
    const store = new HostStateStore(config.stateDir, config.stateFile);
    await store.setPin(PIN);
    host = startHostShell(config, { logger: silentLogger, localLink: null, stopGraceMs: 500, workspace: () => null });
    base = host.url.href.replace(/\/$/, "");
    hostToken = store.ensureToken();
  }

  const hostAssertion = (overrides: Partial<ClaimPayloadInput> = {}) => assertion({ aud: HOST_HOSTNAME, svc: "host-shell", ...overrides });

  async function claimHost(token: string): Promise<ClaimResponse> {
    const reply = await send(base, "POST", "/v1/auth/claim", null, { assertion: token });
    expect(reply.status).toBe(200);
    return ClaimResponseSchema.parse(reply.body);
  }

  test("a device token stands in for the host token; the PIN is still required", async () => {
    await startHost();
    const claimed = await claimHost(await hostAssertion());
    expect(claimed.name).toBe(hostname());
    expect((await send(base, "GET", "/v1/host/lock", claimed.token)).status).toBe(200);
    expect((await send(base, "GET", "/v1/terminals", claimed.token)).status).toBe(401);

    const unlocked = await send(base, "POST", "/v1/host/unlock", claimed.token, { pin: PIN });
    expect(unlocked.status).toBe(200);
    const session = HostSessionSchema.parse(unlocked.body).session;
    expect((await send(base, "GET", "/v1/terminals", session)).status).toBe(200);
    expect((await send(base, "POST", "/v1/auth/ticket", session)).status).toBe(200);

    expect((await send(base, "GET", "/v1/auth/devices", claimed.token)).status).toBe(403);
    const listed = await send(base, "GET", "/v1/auth/devices", hostToken);
    expect(ControllerDeviceListSchema.parse(listed.body).devices.map((device) => device.service)).toEqual(["host-shell"]);

    expect((await send(base, "DELETE", `/v1/auth/devices/${claimed.deviceId}`, claimed.token)).status).toBe(403);
    expect((await send(base, "DELETE", `/v1/auth/devices/${claimed.deviceId}`, hostToken)).status).toBe(204);
    expect((await send(base, "GET", "/v1/host/lock", claimed.token)).status).toBe(401);
    expect((await send(base, "GET", "/v1/terminals", session)).status).toBe(401);
  });

  test("a wrong PIN through a device token still counts toward the lockout", async () => {
    await startHost();
    const claimed = await claimHost(await hostAssertion());
    const wrong = await send(base, "POST", "/v1/host/unlock", claimed.token, { pin: "000000" });
    expect(wrong.status).toBe(403);
    expect((await send(base, "GET", "/v1/host/lock", hostToken)).body.attemptsLeft).toBe(4);
  });

  test("rejects sandbox assertions, replays and other hosts", async () => {
    await startHost();
    const post = (token: string) => send(base, "POST", "/v1/auth/claim", null, { assertion: token });
    expect((await post(await hostAssertion({ svc: "sandbox" }))).body.error.code).toBe("wrong_audience");
    expect((await post(await hostAssertion({ aud: "other-laptop" }))).body.error.code).toBe("wrong_audience");
    const token = await hostAssertion();
    await claimHost(token);
    expect((await post(token)).body.error.code).toBe("assertion_replayed");
  });

  test("a new claim for the same client replaces its token", async () => {
    await startHost();
    const first = await claimHost(await hostAssertion());
    const second = await claimHost(await hostAssertion());
    expect((await send(base, "GET", "/v1/host/lock", first.token)).status).toBe(401);
    expect((await send(base, "GET", "/v1/host/lock", second.token)).status).toBe(200);
  });

  test("claim is disabled when unconfigured", async () => {
    await startHost({});
    const reply = await send(base, "POST", "/v1/auth/claim", null, { assertion: await hostAssertion() });
    expect(reply.status).toBe(404);
    expect(reply.body.error.code).toBe("claim_disabled");
  });
});
