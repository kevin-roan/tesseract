import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  AccountErrorSchema,
  AccountKeysSchema,
  CLAIM_ASSERTION_TTL_SECONDS,
  decodeClaimAssertion,
  DeviceAssertionSchema,
  kidForPublicKey,
  verifyClaimAssertion,
  type ClaimService,
} from "@tesseract/protocol";
import { createHarness, PUBLIC_URL, type Harness } from "./helpers";

let h: Harness;

beforeEach(async () => {
  h = await createHarness();
});

afterEach(async () => {
  await h.close();
});

async function errorCode(response: Response): Promise<string> {
  return AccountErrorSchema.parse(await response.json()).error.code;
}

function requestAssertion(token: string, deviceId: string, service: ClaimService, clientName = "Kevin's iPhone") {
  return h.call("POST", "/v1/devices/assertion", { token, body: { deviceId, service, clientName } });
}

async function keys() {
  return AccountKeysSchema.parse(await (await h.call("GET", "/v1/keys")).json());
}

describe("GET /v1/keys", () => {
  test("serves the signing key without auth", async () => {
    const response = await h.call("GET", "/v1/keys");
    expect(response.status).toBe(200);
    const body = AccountKeysSchema.parse(await response.json());
    expect(body.keys).toHaveLength(1);
    expect(body.keys[0]).toEqual({
      kid: h.signingKey.kid,
      alg: "EdDSA",
      publicKey: Buffer.from(h.signingKey.publicKey).toString("base64url"),
    });
    expect(body.keys[0]!.kid).toBe(await kidForPublicKey(h.signingKey.publicKey));
  });
});

describe("POST /v1/devices/assertion", () => {
  test("signs an assertion that verifies with the protocol helper", async () => {
    const { token, accountId } = await h.signUp();
    const box = await h.addNode(token, "sandbox", "sandbox", "Sandbox-2");
    const response = await requestAssertion(token, box.id, "sandbox");
    expect(response.status).toBe(200);
    const body = DeviceAssertionSchema.parse(await response.json());

    const verified = await verifyClaimAssertion(body.assertion, await keys(), {
      iss: PUBLIC_URL,
      sub: accountId,
      aud: "sandbox-2.tesseract.internal",
      svc: "sandbox",
    });
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;
    const { header, payload } = verified.value;
    expect(header).toEqual({ alg: "EdDSA", kid: h.signingKey.kid, typ: "tesseract-claim+jwt" });
    expect(payload).toMatchObject({ iss: PUBLIC_URL, sub: accountId, aud: "sandbox-2", svc: "sandbox", cnm: "Kevin's iPhone" });
    expect(payload.exp - payload.iat).toBe(CLAIM_ASSERTION_TTL_SECONDS);
    expect(payload.jti).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(new Date(body.expiresAt).getTime()).toBe(payload.exp * 1000);

    const wrongService = await verifyClaimAssertion(body.assertion, await keys(), {
      iss: PUBLIC_URL,
      sub: accountId,
      aud: "sandbox-2",
      svc: "host-shell",
    });
    expect(wrongService.ok).toBe(false);
  });

  test("each assertion gets a fresh jti", async () => {
    const { token } = await h.signUp();
    const box = await h.addNode(token, "sandbox", "box");
    const jtis = new Set<string>();
    for (let i = 0; i < 3; i += 1) {
      const body = DeviceAssertionSchema.parse(await (await requestAssertion(token, box.id, "sandbox")).json());
      const decoded = decodeClaimAssertion(body.assertion);
      if (decoded.ok) jtis.add(decoded.value.payload.jti);
    }
    expect(jtis.size).toBe(3);
  });

  test("host-shell and host-workspace target desktop and server nodes", async () => {
    const { token, accountId } = await h.signUp();
    const desktop = await h.addNode(token, "desktop", "kevins-mac");
    const server = await h.addNode(token, "server", "build-box");
    for (const node of [desktop, server]) {
      for (const service of ["host-shell", "host-workspace"] as const) {
        const response = await requestAssertion(token, node.id, service);
        expect(response.status).toBe(200);
        const body = DeviceAssertionSchema.parse(await response.json());
        const verified = await verifyClaimAssertion(body.assertion, await keys(), {
          iss: PUBLIC_URL,
          sub: accountId,
          aud: node.givenName,
          svc: service,
        });
        expect(verified.ok).toBe(true);
      }
    }
  });

  test("403 when the kind does not fit the service", async () => {
    const { token } = await h.signUp();
    const box = await h.addNode(token, "sandbox", "box");
    const mac = await h.addNode(token, "desktop", "mac");
    const phone = await h.addNode(token, "mobile", "phone");
    for (const [id, service] of [
      [box.id, "host-shell"],
      [box.id, "host-workspace"],
      [mac.id, "sandbox"],
      [phone.id, "sandbox"],
      [phone.id, "host-shell"],
    ] as const) {
      const response = await requestAssertion(token, id, service);
      expect(response.status).toBe(403);
      expect(await errorCode(response)).toBe("forbidden");
    }
  });

  test("403 for a node of another account or an unknown node", async () => {
    const alice = await h.signUp("alice@example.com");
    const bob = await h.signUp("bob@example.com");
    await h.addNode(alice.token, "sandbox", "alice-box");
    const bobBox = await h.addNode(bob.token, "sandbox", "bob-box");
    for (const id of [bobBox.id, "9999"]) {
      const response = await requestAssertion(alice.token, id, "sandbox");
      expect(response.status).toBe(403);
      expect(await errorCode(response)).toBe("forbidden");
    }
  });

  test("403 for an account with no Headscale user yet", async () => {
    const { token } = await h.signUp();
    expect((await requestAssertion(token, "1", "sandbox")).status).toBe(403);
  });

  test("400 for an invalid body, 401 without a session", async () => {
    const { token } = await h.signUp();
    const box = await h.addNode(token, "sandbox", "box");
    for (const body of [
      { deviceId: box.id, service: "toaster", clientName: "x" },
      { deviceId: box.id, service: "sandbox", clientName: "" },
      { deviceId: box.id, service: "sandbox", clientName: "x".repeat(65) },
      { service: "sandbox", clientName: "x" },
    ]) {
      const response = await h.call("POST", "/v1/devices/assertion", { token, body });
      expect(response.status).toBe(400);
      expect(await errorCode(response)).toBe("invalid_request");
    }
    expect((await requestAssertion("", box.id, "sandbox")).status).toBe(401);
  });

  test("502 when Headscale fails", async () => {
    const { token } = await h.signUp();
    const box = await h.addNode(token, "sandbox", "box");
    h.headscale.failNext = true;
    const response = await requestAssertion(token, box.id, "sandbox");
    expect(response.status).toBe(502);
    expect(await errorCode(response)).toBe("tailnet_unavailable");
  });
});

describe("demo account", () => {
  test("may only get assertions for sandbox nodes", async () => {
    const { token, accountId } = await h.signUp("review@example.com");
    const box = await h.addNode(token, "sandbox", "box");
    const mac = await h.addNode(token, "desktop", "mac");
    h.store.setDemo(accountId, true);

    expect((await requestAssertion(token, box.id, "sandbox")).status).toBe(200);
    for (const service of ["host-shell", "host-workspace"] as const) {
      const response = await requestAssertion(token, mac.id, service);
      expect(response.status).toBe(403);
      expect(await errorCode(response)).toBe("forbidden");
    }
  });

  test("may only create sandbox and mobile device keys", async () => {
    const { token, accountId } = await h.signUp("review@example.com");
    h.store.setDemo(accountId, true);
    for (const kind of ["sandbox", "mobile"]) {
      expect((await h.call("POST", "/v1/devices/keys", { token, body: { kind, hostname: kind } })).status).toBe(201);
    }
    for (const kind of ["desktop", "server"]) {
      const response = await h.call("POST", "/v1/devices/keys", { token, body: { kind, hostname: kind } });
      expect(response.status).toBe(403);
      expect(await errorCode(response)).toBe("forbidden");
    }
    expect(h.headscale.keys).toHaveLength(2);
  });
});

describe("per-account rate limit", () => {
  test("device keys and assertions share one budget per account", async () => {
    await h.close();
    h = await createHarness({ accountLimit: { max: 3, windowMs: 60 * 60_000 } });
    const alice = await h.signUp("alice@example.com");
    const box = await h.addNode(alice.token, "sandbox", "box");
    expect((await requestAssertion(alice.token, box.id, "sandbox")).status).toBe(200);
    expect((await h.call("POST", "/v1/devices/keys", { token: alice.token, body: { kind: "mobile", hostname: "p" } })).status).toBe(201);

    const limited = await requestAssertion(alice.token, box.id, "sandbox");
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(3500);
    expect(await errorCode(limited)).toBe("rate_limited");
    expect((await h.call("POST", "/v1/devices/keys", { token: alice.token, body: { kind: "mobile", hostname: "p" } })).status).toBe(429);

    const bob = await h.signUp("bob@example.com");
    expect((await h.call("POST", "/v1/devices/keys", { token: bob.token, body: { kind: "mobile", hostname: "p" } })).status).toBe(201);
  });
});
