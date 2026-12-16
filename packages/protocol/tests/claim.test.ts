import { beforeAll, describe, expect, test } from "bun:test";
import {
  ACCOUNT_ROUTES,
  AccountKeysSchema,
  base64ToBytes,
  bytesToBase64,
  bytesToBase64Url,
  CLAIM_ASSERTION_TTL_SECONDS,
  ClaimAssertionPayloadSchema,
  ClaimResponseSchema,
  ControllerDeviceListSchema,
  createClaimAssertionPayload,
  decodeClaimAssertion,
  DEFAULT_ACCOUNT_URL,
  DeviceAssertionRequestSchema,
  ERROR_STATUS,
  generateClaimSigningKey,
  importClaimSigningKey,
  isPlaceholderAccountUrl,
  kidForPublicKey,
  normalizeClaimAudience,
  pkcs8FromText,
  publicKeyToJwk,
  publicKeyToRaw,
  resolveAccountUrl,
  restPaths,
  SetPasswordSchema,
  signClaimAssertion,
  verifyClaimAssertion,
  accountKeyFromPublicKey,
  type AccountKeys,
  type ClaimAssertionPayload,
  type ClaimSigningKey,
  type ClaimVerifyExpectations,
} from "../src";

const ISS = "https://account.example.com";
const NOW = Date.UTC(2026, 10, 27, 12, 0, 0);
const NOW_S = Math.floor(NOW / 1000);

let signer: ClaimSigningKey & { pkcs8Pem: string };
let other: ClaimSigningKey & { pkcs8Pem: string };
let keys: AccountKeys;

const expectations = (overrides: Partial<ClaimVerifyExpectations> = {}): ClaimVerifyExpectations => ({
  iss: ISS,
  sub: "acc_1",
  aud: "kevins-sandbox",
  svc: "sandbox",
  now: NOW,
  ...overrides,
});

const payload = (overrides: Partial<ClaimAssertionPayload> = {}): ClaimAssertionPayload => ({
  iss: ISS,
  sub: "acc_1",
  aud: "kevins-sandbox",
  svc: "sandbox",
  cnm: "Kevin's iPhone",
  iat: NOW_S,
  exp: NOW_S + CLAIM_ASSERTION_TTL_SECONDS,
  jti: "AAAAAAAAAAAAAAAAAAAAAA",
  ...overrides,
});

const sign = (overrides: Partial<ClaimAssertionPayload> = {}, key: ClaimSigningKey = signer) =>
  signClaimAssertion(key.privateKey, key.kid, payload(overrides));

const encodeJson = (value: unknown) => bytesToBase64Url(new TextEncoder().encode(JSON.stringify(value)));

beforeAll(async () => {
  signer = await generateClaimSigningKey();
  other = await generateClaimSigningKey();
  keys = { keys: [await accountKeyFromPublicKey(signer.publicKey)] };
});

describe("account URL", () => {
  test("the built-in URL is a placeholder", () => {
    expect(isPlaceholderAccountUrl(DEFAULT_ACCOUNT_URL)).toBe(true);
    expect(isPlaceholderAccountUrl("https://ACCOUNT.Example.INVALID/")).toBe(true);
    expect(isPlaceholderAccountUrl("http://invalid")).toBe(true);
    expect(isPlaceholderAccountUrl("https://account.example.com")).toBe(false);
    expect(isPlaceholderAccountUrl("https://invalid.example.com")).toBe(false);
    expect(isPlaceholderAccountUrl("not a url")).toBe(false);
  });

  test("resolves override, then build value, then the default", () => {
    expect(resolveAccountUrl("https://mine.example/", "https://build.example")).toBe("https://mine.example");
    expect(resolveAccountUrl("  ", "https://build.example")).toBe("https://build.example");
    expect(resolveAccountUrl(undefined, null)).toBe(DEFAULT_ACCOUNT_URL);
    expect(resolveAccountUrl()).toBe(DEFAULT_ACCOUNT_URL);
  });
});

describe("routes and codes", () => {
  test("account and controller paths", () => {
    expect(ACCOUNT_ROUTES.keys).toBe("/v1/keys");
    expect(ACCOUNT_ROUTES.deviceAssertion).toBe("/v1/devices/assertion");
    expect(ACCOUNT_ROUTES.password).toBe("/v1/me/password");
    expect(restPaths.authClaim()).toBe("/v1/auth/claim");
    expect(restPaths.authDevices()).toBe("/v1/auth/devices");
    expect(restPaths.authDevice("dev 1")).toBe("/v1/auth/devices/dev%201");
  });

  test("claim error statuses", () => {
    expect(ERROR_STATUS.claim_disabled).toBe(404);
    expect(ERROR_STATUS.invalid_assertion).toBe(401);
    expect(ERROR_STATUS.assertion_replayed).toBe(401);
    expect(ERROR_STATUS.wrong_audience).toBe(403);
    expect(ERROR_STATUS.wrong_account).toBe(403);
    expect(ERROR_STATUS.rate_limited).toBe(429);
    expect(ERROR_STATUS.not_configured).toBe(503);
  });
});

describe("claim schemas", () => {
  test("device assertion request", () => {
    expect(DeviceAssertionRequestSchema.parse({ deviceId: "7", service: "host-shell", clientName: " Phone " }).clientName).toBe("Phone");
    expect(DeviceAssertionRequestSchema.safeParse({ deviceId: "7", service: "printer", clientName: "x" }).success).toBe(false);
    expect(DeviceAssertionRequestSchema.safeParse({ deviceId: "7", service: "sandbox", clientName: "" }).success).toBe(false);
    expect(DeviceAssertionRequestSchema.safeParse({ deviceId: "7", service: "sandbox", clientName: "x".repeat(65) }).success).toBe(false);
  });

  test("account keys", () => {
    expect(AccountKeysSchema.parse(keys).keys[0]?.alg).toBe("EdDSA");
    expect(AccountKeysSchema.safeParse({ keys: [{ kid: "nothex", alg: "EdDSA", publicKey: "a" }] }).success).toBe(false);
    expect(AccountKeysSchema.safeParse({ keys: [{ ...keys.keys[0], alg: "RS256" }] }).success).toBe(false);
  });

  test("set password", () => {
    expect(SetPasswordSchema.safeParse({ newPassword: "0123456789" }).success).toBe(true);
    expect(SetPasswordSchema.safeParse({ currentPassword: "old", newPassword: "0123456789" }).success).toBe(true);
    expect(SetPasswordSchema.safeParse({ newPassword: "short" }).success).toBe(false);
  });

  test("claim response and device list", () => {
    expect(ClaimResponseSchema.parse({ token: "t", deviceId: "d", name: "sandbox" }).name).toBe("sandbox");
    const list = ControllerDeviceListSchema.parse({
      devices: [{ id: "d", name: "Phone", accountId: "acc_1", service: "sandbox", createdAt: "2026-11-27T12:00:00.000Z", lastUsedAt: null }],
    });
    expect(list.devices).toHaveLength(1);
  });
});

describe("keys", () => {
  test("kid is the first 16 hex chars of SHA-256 of the raw key", async () => {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(signer.publicKey)));
    const hex = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
    expect(signer.kid).toBe(hex.slice(0, 16));
    expect(await kidForPublicKey(signer.publicKey)).toBe(signer.kid);
    expect(signer.publicKey).toHaveLength(32);
  });

  test("PEM and base64 PKCS8 load to the same key", async () => {
    const fromPem = await importClaimSigningKey(signer.pkcs8Pem);
    const der = pkcs8FromText(signer.pkcs8Pem);
    if (!der) throw new Error("pem did not parse");
    const fromBase64 = await importClaimSigningKey(bytesToBase64(der));
    const fromDer = await importClaimSigningKey(der);
    expect(fromPem.kid).toBe(signer.kid);
    expect(fromBase64.kid).toBe(signer.kid);
    expect(fromDer.kid).toBe(signer.kid);
    expect(pkcs8FromText("-----BEGIN PUBLIC KEY-----\nAAAA\n-----END PUBLIC KEY-----")).toBeNull();
    await expect(importClaimSigningKey("not a key")).rejects.toThrow();
  });

  test("public key round trips through JWK and base64url", async () => {
    const jwk = publicKeyToJwk(signer.publicKey);
    expect(jwk).toEqual({ kty: "OKP", crv: "Ed25519", x: keys.keys[0]!.publicKey });
    expect(await publicKeyToRaw(jwk)).toEqual(signer.publicKey);
    expect(await publicKeyToRaw(jwk.x)).toEqual(signer.publicKey);
    await expect(publicKeyToRaw("AAAA")).rejects.toThrow();
  });

  test("base64 helpers", () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
    expect(base64ToBytes(bytesToBase64Url(bytes))).toEqual(bytes);
    expect(base64ToBytes(bytesToBase64Url(bytes.slice(0, 7)))).toEqual(bytes.slice(0, 7));
    expect(base64ToBytes("a$b=")).toBeNull();
    expect(base64ToBytes("abcde")).toBeNull();
    expect(base64ToBytes("AB")).toBeNull();
  });
});

describe("claim assertions", () => {
  test("a valid assertion verifies and decodes", async () => {
    const token = await sign();
    expect(token.split(".")).toHaveLength(3);
    const decoded = decodeClaimAssertion(token);
    expect(decoded.ok && decoded.value.header).toEqual({ alg: "EdDSA", kid: signer.kid, typ: "tesseract-claim+jwt" });
    const result = await verifyClaimAssertion(token, keys, expectations());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.payload.cnm).toBe("Kevin's iPhone");
  });

  test("signs from a PEM string too", async () => {
    const token = await signClaimAssertion(signer.pkcs8Pem, signer.kid, payload());
    expect((await verifyClaimAssertion(token, keys, expectations())).ok).toBe(true);
  });

  test("createClaimAssertionPayload fills iat, exp, jti and a normalized aud", () => {
    const created = createClaimAssertionPayload({ iss: `${ISS}/`, sub: "acc_1", aud: "Kevins-Sandbox.tesseract.internal", svc: "sandbox", cnm: "Phone", now: NOW });
    expect(created).toMatchObject({ iss: ISS, aud: "kevins-sandbox", iat: NOW_S, exp: NOW_S + 120 });
    expect(created.jti).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(createClaimAssertionPayload({ iss: ISS, sub: "a", aud: "b", svc: "sandbox", cnm: "c" }).jti).not.toBe(created.jti);
  });

  test("expired", async () => {
    const token = await sign({ iat: NOW_S - 200, exp: NOW_S - 31 });
    const result = await verifyClaimAssertion(token, keys, expectations());
    expect(!result.ok && result.error).toMatchObject({ code: "invalid_assertion", reason: "expired" });
  });

  test("expiry within the clock skew is accepted", async () => {
    const token = await sign({ iat: NOW_S - 140, exp: NOW_S - 20 });
    expect((await verifyClaimAssertion(token, keys, expectations())).ok).toBe(true);
  });

  test("issued in the future", async () => {
    const token = await sign({ iat: NOW_S + 60, exp: NOW_S + 180 });
    const result = await verifyClaimAssertion(token, keys, expectations());
    expect(!result.ok && result.error).toMatchObject({ code: "invalid_assertion", reason: "not_yet_valid" });
    const nearFuture = await sign({ iat: NOW_S + 20, exp: NOW_S + 140 });
    expect((await verifyClaimAssertion(nearFuture, keys, expectations())).ok).toBe(true);
  });

  test("lifetime over 300 s or non-positive", async () => {
    const tooLong = await verifyClaimAssertion(await sign({ exp: NOW_S + 301 }), keys, expectations());
    expect(!tooLong.ok && tooLong.error).toMatchObject({ code: "invalid_assertion", reason: "lifetime_too_long" });
    const inverted = await verifyClaimAssertion(await sign({ exp: NOW_S }), keys, expectations());
    expect(!inverted.ok && inverted.error.reason).toBe("lifetime_too_long");
    expect((await verifyClaimAssertion(await sign({ exp: NOW_S + 300 }), keys, expectations())).ok).toBe(true);
  });

  test("unknown kid", async () => {
    const token = await sign({}, other);
    const result = await verifyClaimAssertion(token, keys, expectations());
    expect(!result.ok && result.error).toMatchObject({ code: "invalid_assertion", reason: "unknown_kid", kid: other.kid });
    expect((await verifyClaimAssertion(token, { keys: [...keys.keys, await accountKeyFromPublicKey(other.publicKey)] }, expectations())).ok).toBe(true);
  });

  test("known kid but signed by another key", async () => {
    const token = await signClaimAssertion(other.privateKey, signer.kid, payload());
    const result = await verifyClaimAssertion(token, keys, expectations());
    expect(!result.ok && result.error).toMatchObject({ code: "invalid_assertion", reason: "bad_signature" });
  });

  test("tampered payload", async () => {
    const [header, , signature] = (await sign()).split(".");
    const forged = `${header}.${encodeJson(payload({ sub: "acc_2" }))}.${signature}`;
    const result = await verifyClaimAssertion(forged, keys, expectations({ sub: "acc_2" }));
    expect(!result.ok && result.error).toMatchObject({ code: "invalid_assertion", reason: "bad_signature" });
  });

  test("tampered header and signature", async () => {
    const [, body, signature] = (await sign()).split(".");
    const noneHeader = `${encodeJson({ alg: "none", kid: signer.kid, typ: "tesseract-claim+jwt" })}.${body}.${signature}`;
    expect(((await verifyClaimAssertion(noneHeader, keys, expectations())) as { error: { reason: string } }).error.reason).toBe("malformed");
    const [header] = (await sign()).split(".");
    const sig = base64ToBytes(signature!)!;
    sig[0] = sig[0]! ^ 1;
    const flipped = `${header}.${body}.${bytesToBase64Url(sig)}`;
    expect(((await verifyClaimAssertion(flipped, keys, expectations())) as { error: { reason: string } }).error.reason).toBe("bad_signature");
  });

  test("malformed tokens", async () => {
    for (const token of ["", "a.b", "a.b.c.d", "!!.!!.!!", `${encodeJson({})}.${encodeJson({})}.AAAA`]) {
      const result = await verifyClaimAssertion(token, keys, expectations());
      expect(!result.ok && result.error).toMatchObject({ code: "invalid_assertion", reason: "malformed" });
      expect(decodeClaimAssertion(token).ok).toBe(false);
    }
  });

  test("audience is compared case-insensitively against the first label", async () => {
    const token = await sign({ aud: "kevins-sandbox" });
    expect((await verifyClaimAssertion(token, keys, expectations({ aud: "Kevins-Sandbox" }))).ok).toBe(true);
    expect((await verifyClaimAssertion(token, keys, expectations({ aud: "KEVINS-SANDBOX.tesseract.internal." }))).ok).toBe(true);
    expect((await verifyClaimAssertion(await sign({ aud: "Kevins-Sandbox" }), keys, expectations())).ok).toBe(true);
    const wrong = await verifyClaimAssertion(token, keys, expectations({ aud: "kevins-desktop" }));
    expect(!wrong.ok && wrong.error).toMatchObject({ code: "wrong_audience", reason: "wrong_audience" });
    const dotted = await verifyClaimAssertion(await sign({ aud: "kevins-sandbox.evil" }), keys, expectations());
    expect(!dotted.ok && dotted.error.code).toBe("wrong_audience");
  });

  test("wrong account", async () => {
    const result = await verifyClaimAssertion(await sign(), keys, expectations({ sub: "acc_2" }));
    expect(!result.ok && result.error).toMatchObject({ code: "wrong_account", reason: "wrong_account" });
  });

  test("wrong service", async () => {
    const result = await verifyClaimAssertion(await sign({ svc: "host-shell" }), keys, expectations({ svc: "host-workspace" }));
    expect(!result.ok && result.error).toMatchObject({ code: "wrong_audience", reason: "wrong_service" });
  });

  test("wrong issuer, trailing slash ignored", async () => {
    const token = await sign();
    expect((await verifyClaimAssertion(token, keys, expectations({ iss: `${ISS}/` }))).ok).toBe(true);
    const result = await verifyClaimAssertion(token, keys, expectations({ iss: "https://other.example.com" }));
    expect(!result.ok && result.error).toMatchObject({ code: "invalid_assertion", reason: "wrong_issuer" });
  });

  test("signing rejects a payload outside the schema", async () => {
    await expect(signClaimAssertion(signer.privateKey, signer.kid, payload({ jti: "short" }))).rejects.toThrow();
    expect(ClaimAssertionPayloadSchema.safeParse(payload({ svc: "printer" as never })).success).toBe(false);
  });

  test("normalizeClaimAudience", () => {
    expect(normalizeClaimAudience(" Host.Tesseract.Internal. ")).toBe("host");
    expect(normalizeClaimAudience("host")).toBe("host");
  });
});
