import { describe, expect, it } from "vitest";
import type { SandboxTailnetState } from "../../../shared/contracts/sandbox";
import { sandboxTailnetPolling, sandboxTailnetView } from "./model";

const OFF: SandboxTailnetState = { status: "off", authUrl: null, dnsName: null, magicDnsSuffix: null, user: null, error: null };

describe("sandbox tailnet row", () => {
  it("hides outside the tailscale mode and offers Approve while the sidecar waits", () => {
    expect(sandboxTailnetView(null)).toBeNull();
    expect(sandboxTailnetView(OFF)).toBeNull();
    expect(sandboxTailnetView({ ...OFF, status: "needs_login", authUrl: "https://login.tailscale.com/a/1" })).toMatchObject({ tone: "pending", approve: true });
    expect(sandboxTailnetView({ ...OFF, status: "needs_approval", error: "x" })).toMatchObject({ tone: "warning", approve: false });
    expect(sandboxTailnetView({ ...OFF, status: "running", dnsName: "box.tail1.ts.net", user: { loginName: "me@x", displayName: "Me" } })).toEqual({
      tone: "ok",
      subtitle: "Your phone reaches it as box.tail1.ts.net (me@x)",
      approve: false,
    });
  });

  it("polls only while the login is pending", () => {
    expect(sandboxTailnetPolling({ ...OFF, status: "needs_login" })).toBe(true);
    expect(sandboxTailnetPolling({ ...OFF, status: "starting" })).toBe(true);
    expect(sandboxTailnetPolling({ ...OFF, status: "running" })).toBe(false);
    expect(sandboxTailnetPolling(OFF)).toBe(false);
  });
});
