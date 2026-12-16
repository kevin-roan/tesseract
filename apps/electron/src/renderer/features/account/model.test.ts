import { describe, expect, it } from "vitest";
import { TAILNET_NEEDS_LOGIN, TAILNET_RUNNING } from "../../fixtures/account/data";
import { accountConfigured, canSubmitSignIn, savedServer, serverConfigured, signedInAs, tailscaleSignIn } from "./model";

const placeholder = { serverUrl: "https://account.tesseract.invalid", serverSource: "default" as const, placeholder: true };
const built = { serverUrl: "https://account.example", serverSource: "build" as const, placeholder: false };
const saved = { serverUrl: "https://mine.example", serverSource: "saved" as const, placeholder: false };

describe("account form model", () => {
  it("shows only a saved custom server in the field", () => {
    expect(savedServer(saved)).toBe("https://mine.example");
    expect(savedServer(built)).toBe("");
    expect(savedServer(null)).toBe("");
  });

  it("knows when sign-in can reach a real account service", () => {
    expect(serverConfigured(placeholder, null)).toBe(false);
    expect(serverConfigured(built, null)).toBe(true);
    expect(serverConfigured(placeholder, "https://account.dev.example")).toBe(true);
    expect(serverConfigured(built, "https://x.invalid")).toBe(false);
    expect(serverConfigured(saved, "")).toBe(true);
    expect(serverConfigured(placeholder, "")).toBe(false);
    expect(serverConfigured(null, null)).toBe(false);
  });

  it("needs a configured server, an email and a password", () => {
    expect(canSubmitSignIn({ email: "me@example.com", password: "pw" }, true)).toBe(true);
    expect(canSubmitSignIn({ email: "me@example.com", password: "pw" }, false)).toBe(false);
    expect(canSubmitSignIn({ email: " ", password: "pw" }, true)).toBe(false);
  });
});

describe("Sign in with Tailscale", () => {
  it("shows the account UI only for a configured account server", () => {
    expect(accountConfigured(null)).toBe(false);
    expect(accountConfigured({ placeholder: true, account: null })).toBe(false);
    expect(accountConfigured({ placeholder: false, account: null })).toBe(true);
  });

  it("maps the host node to a status row and its button", () => {
    expect(tailscaleSignIn(null)).toBeNull();
    expect(tailscaleSignIn(TAILNET_NEEDS_LOGIN)).toMatchObject({ tone: "pending", action: "sign-in", signedIn: false });
    expect(tailscaleSignIn(TAILNET_RUNNING)).toEqual({
      tone: "ok",
      subtitle: "Signed in as dev@example.com. This computer is devbox-host.",
      action: "sign-out",
      signedIn: true,
    });
    expect(tailscaleSignIn({ ...TAILNET_RUNNING, control: "account" })?.action).toBeNull();
    expect(tailscaleSignIn({ ...TAILNET_RUNNING, status: "starting" })).toMatchObject({ tone: "running", action: null });
    expect(tailscaleSignIn({ ...TAILNET_RUNNING, status: "off", tailscaleDetected: true })?.subtitle).toMatch(/Tailscale is running/);
    expect(tailscaleSignIn({ ...TAILNET_RUNNING, status: "error", error: "boom" })?.subtitle).toBe("Couldn't connect: boom");
    expect(tailscaleSignIn({ ...TAILNET_RUNNING, status: "missing" })?.tone).toBe("warning");
  });

  it("asks for a new sign-in once the node key expired", () => {
    const expired = { ...TAILNET_NEEDS_LOGIN, keyExpiry: "2026-01-01T00:00:00.000Z" };
    expect(tailscaleSignIn(expired, Date.parse("2026-06-01T00:00:00.000Z"))?.subtitle).toBe("Your sign-in expired; sign in again");
  });

  it("names who same-account phones sign in as", () => {
    expect(signedInAs(null, TAILNET_RUNNING)).toBe("dev@example.com");
    expect(signedInAs(null, TAILNET_NEEDS_LOGIN)).toBeNull();
    expect(signedInAs({ account: { id: "a", email: "x@y", displayName: "X", provider: "password", createdAt: "2026-01-01T00:00:00.000Z" } }, null)).toBe("X");
  });
});
