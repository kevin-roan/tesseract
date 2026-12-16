import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { AccountErrorSchema, AccountSessionSchema } from "@tesseract/protocol";
import { SESSION_TTL_MS } from "../src/tokens";
import { createHarness, type Harness } from "./helpers";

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

async function signIn(email: string, password: string): Promise<Response> {
  return h.call("POST", "/v1/sessions", { body: { email, password } });
}

async function appleSession(): Promise<string> {
  const response = await h.call("POST", "/v1/sessions/apple", { body: { identityToken: await h.apple.token() } });
  return AccountSessionSchema.parse(await response.json()).token;
}

describe("POST /v1/me/password", () => {
  test("an Apple account sets a first password without currentPassword and can then sign in by email", async () => {
    const token = await appleSession();
    const other = await appleSession();
    const response = await h.call("POST", "/v1/me/password", { token, body: { newPassword: "brand new password" } });
    expect(response.status).toBe(204);
    const signedIn = await signIn("apple@example.com", "brand new password");
    expect(signedIn.status).toBe(200);
    expect(AccountSessionSchema.parse(await signedIn.json()).account.provider).toBe("apple");
    expect((await h.call("GET", "/v1/me", { token })).status).toBe(200);
    expect((await h.call("GET", "/v1/me", { token: other })).status).toBe(401);
  });

  test("changing a password requires the current one and revokes the other sessions", async () => {
    const { token } = await h.signUp("pw@example.com", "old password 123");
    const other = AccountSessionSchema.parse(await (await signIn("pw@example.com", "old password 123")).json()).token;

    const missing = await h.call("POST", "/v1/me/password", { token, body: { newPassword: "new password 456" } });
    expect(missing.status).toBe(400);
    expect(await errorCode(missing)).toBe("invalid_request");

    const wrong = await h.call("POST", "/v1/me/password", {
      token,
      body: { currentPassword: "not my password", newPassword: "new password 456" },
    });
    expect(wrong.status).toBe(401);
    expect(await errorCode(wrong)).toBe("invalid_credentials");
    expect((await h.call("GET", "/v1/me", { token: other })).status).toBe(200);

    const ok = await h.call("POST", "/v1/me/password", {
      token,
      body: { currentPassword: "old password 123", newPassword: "new password 456" },
    });
    expect(ok.status).toBe(204);
    expect((await h.call("GET", "/v1/me", { token })).status).toBe(200);
    expect((await h.call("GET", "/v1/me", { token: other })).status).toBe(401);
    expect((await signIn("pw@example.com", "old password 123")).status).toBe(401);
    expect((await signIn("pw@example.com", "new password 456")).status).toBe(200);
  });

  test("rejects a short new password and requires a session", async () => {
    const token = await appleSession();
    const short = await h.call("POST", "/v1/me/password", { token, body: { newPassword: "short" } });
    expect(short.status).toBe(400);
    expect((await h.call("POST", "/v1/me/password", { body: { newPassword: "long enough pass" } })).status).toBe(401);
  });

  test("the demo account cannot change its password", async () => {
    const { token, accountId } = await h.signUp("review@example.com", "review password 1");
    h.store.setDemo(accountId, true);
    const response = await h.call("POST", "/v1/me/password", {
      token,
      body: { currentPassword: "review password 1", newPassword: "hijacked password" },
    });
    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe("forbidden");
  });

  test("wrong current passwords are rate limited per account", async () => {
    await h.close();
    h = await createHarness({ signInLimit: { max: 2, windowMs: 60_000 } });
    const { token } = await h.signUp("pw@example.com", "old password 123");
    const body = { currentPassword: "nope nope nope", newPassword: "new password 456" };
    expect((await h.call("POST", "/v1/me/password", { token, body })).status).toBe(401);
    expect((await h.call("POST", "/v1/me/password", { token, body })).status).toBe(401);
    expect((await h.call("POST", "/v1/me/password", { token, body, ip: "198.51.100.9" })).status).toBe(429);
  });
});

describe("sliding session expiry", () => {
  function expiresAt(): number {
    return h.store.db.query<{ expires_at: number }, []>("SELECT expires_at FROM sessions").get()!.expires_at;
  }

  test("extends a session with less than half its TTL left", async () => {
    const { token } = await h.signUp();
    const near = Date.now() + SESSION_TTL_MS / 2 - 60_000;
    h.store.db.query("UPDATE sessions SET expires_at = ?").run(near);
    expect((await h.call("GET", "/v1/me", { token })).status).toBe(200);
    expect(expiresAt()).toBeGreaterThan(Date.now() + SESSION_TTL_MS - 60_000);
  });

  test("leaves a fresh session alone", async () => {
    const { token } = await h.signUp();
    const fresh = Date.now() + SESSION_TTL_MS - 3_600_000;
    h.store.db.query("UPDATE sessions SET expires_at = ?").run(fresh);
    expect((await h.call("GET", "/v1/me", { token })).status).toBe(200);
    expect(expiresAt()).toBe(fresh);
  });
});
