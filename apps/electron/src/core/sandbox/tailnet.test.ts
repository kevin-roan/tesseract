import { describe, expect, it } from "vitest";
import { learnedTailnetDomain, parseSidecarStatus, sidecarContainer, sidecarStatusArgs, sidecarTailnetState } from "./tailnet";

const RUNNING = JSON.stringify({
  BackendState: "Running",
  AuthURL: "",
  MagicDNSSuffix: "tail1234.ts.net",
  CurrentTailnet: { Name: "me@example.com", MagicDNSSuffix: "tail1234.ts.net", MagicDNSEnabled: true },
  Self: { DNSName: "tesseract-sandbox.tail1234.ts.net.", UserID: 42 },
  User: { "42": { LoginName: "me@example.com", DisplayName: "Me" } },
});

describe("sandbox tailscale sidecar status", () => {
  it("reads the login URL while the sidecar needs a login", () => {
    expect(parseSidecarStatus(JSON.stringify({ BackendState: "NeedsLogin", AuthURL: "https://login.tailscale.com/a/abc" }))).toMatchObject({
      status: "needs_login",
      authUrl: "https://login.tailscale.com/a/abc",
    });
    expect(parseSidecarStatus(JSON.stringify({ BackendState: "NeedsLogin", AuthURL: "" })).status).toBe("starting");
    expect(parseSidecarStatus(JSON.stringify({ BackendState: "NoState" })).status).toBe("starting");
  });

  it("reads the node name, domain and owner once running", () => {
    expect(parseSidecarStatus(RUNNING)).toEqual({
      status: "running",
      authUrl: null,
      dnsName: "tesseract-sandbox.tail1234.ts.net",
      magicDnsSuffix: "tail1234.ts.net",
      user: { loginName: "me@example.com", displayName: "Me" },
      error: null,
    });
  });

  it("reports device approval, a stopped node and unreadable output", () => {
    expect(parseSidecarStatus(JSON.stringify({ BackendState: "NeedsMachineAuth" })).status).toBe("needs_approval");
    expect(parseSidecarStatus(JSON.stringify({ BackendState: "Stopped" })).status).toBe("error");
    expect(parseSidecarStatus("nope").status).toBe("error");
  });

  it("asks the sidecar container on containerboot's socket", async () => {
    expect(sidecarContainer("tesseract")).toBe("tesseract-tailscale-1");
    expect(sidecarStatusArgs("c").slice(0, 4)).toEqual(["exec", "c", "sh", "-c"]);
    expect(sidecarStatusArgs("c")[4]).toContain('--socket="${TS_SOCKET:-/tmp/tailscaled.sock}" status --json');
    const calls: string[][] = [];
    const run = async (_file: string, args: readonly string[]) => {
      calls.push([...args]);
      return { code: 0, stdout: RUNNING, stderr: "", timedOut: false };
    };
    expect((await sidecarTailnetState({ run }, {}, { TESSERACT_MODE: "local" })).status).toBe("off");
    expect(calls).toEqual([]);
    expect((await sidecarTailnetState({ run }, {}, { TESSERACT_MODE: "tailscale", TESSERACT_COMPOSE_PROJECT: "p" })).status).toBe("running");
    expect(calls[0]?.[1]).toBe("p-tailscale-1");
    const down = async () => ({ code: 1, stdout: "", stderr: "No such container", timedOut: false });
    expect((await sidecarTailnetState({ run: down }, {}, { TESSERACT_MODE: "tailscale" })).status).toBe("off");
  });

  it("learns the tailnet domain only after the first login and only once", () => {
    const running = parseSidecarStatus(RUNNING);
    expect(learnedTailnetDomain({ TESSERACT_MODE: "tailscale", TS_TAILNET_DOMAIN: "" }, running)).toBe("tail1234.ts.net");
    expect(learnedTailnetDomain({ TESSERACT_MODE: "tailscale", TS_TAILNET_DOMAIN: "tail1234.ts.net" }, running)).toBeNull();
    expect(learnedTailnetDomain({ TESSERACT_MODE: "local" }, running)).toBeNull();
    expect(learnedTailnetDomain({ TESSERACT_MODE: "tailscale" }, parseSidecarStatus(JSON.stringify({ BackendState: "NeedsLogin" })))).toBeNull();
  });
});
