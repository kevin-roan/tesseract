import { describe, expect, test } from "bun:test";
import {
  CLAIM_SERVICE_PORTS,
  describeServiceHealth,
  HealthSchema,
  HostHealthSchema,
  isTailscaleControlUrl,
  parseClaimRequest,
  PROTOCOL_VERSION,
  TAILNET_ENV,
  TailnetFileTargetListSchema,
  TailnetStatusSchema,
  TailnetWaitingFileListSchema,
  TailnetWhoIsSchema,
} from "../src";

const base = { state: "running", hostName: "pc", dnsName: "pc.tail1.ts.net", ips: ["100.64.0.1"], magicDnsSuffix: "tail1.ts.net", loginServer: "https://controlplane.tailscale.com", error: null };

describe("tailnet status (ADR 0017)", () => {
  test("parses the native status with identity fields", () => {
    const status = TailnetStatusSchema.parse({
      ...base,
      authUrl: null,
      nodeId: "nSelf",
      selfUser: { loginName: "me@gmail.com", displayName: "Me" },
      keyExpiry: "2027-05-01T12:00:00Z",
      peers: [
        { id: "n1", hostName: "phone", dnsName: "phone.tail1.ts.net", ips: ["100.64.0.2"], os: "android", online: true, userLoginName: "me@gmail.com", tags: [] },
        { id: "n2", hostName: "srv", dnsName: null, ips: [], os: null, online: false, userLoginName: null, tags: ["tag:server"] },
      ],
    });
    expect(status.selfUser?.loginName).toBe("me@gmail.com");
    expect(status.peers[1]?.userLoginName).toBeNull();
  });

  test("accepts statuses of older native builds and the needs_login URL", () => {
    expect(TailnetStatusSchema.parse({ ...base, peers: [{ hostName: "a", dnsName: null, ips: [], os: null, online: true }] }).authUrl).toBeUndefined();
    const login = TailnetStatusSchema.parse({ ...base, state: "needs_login", authUrl: "https://login.tailscale.com/a/x", peers: [] });
    expect(login.authUrl).toBe("https://login.tailscale.com/a/x");
  });

  test("whois and taildrop payloads", () => {
    expect(TailnetWhoIsSchema.parse({ user: null, node: null })).toEqual({ user: null, node: null });
    expect(TailnetWhoIsSchema.parse({ user: { loginName: "me@github", displayName: "me" }, node: { id: "n1", name: "a.ts.net", hostName: "a", tags: [] } }).user?.loginName).toBe("me@github");
    expect(TailnetFileTargetListSchema.parse([{ id: "n1", hostName: "pc", dnsName: null, os: "linux", online: true }])).toHaveLength(1);
    expect(TailnetWaitingFileListSchema.safeParse([{ name: "a.txt", size: -1 }]).success).toBe(false);
  });

  test("control URL and env constants", () => {
    expect(isTailscaleControlUrl("")).toBe(true);
    expect(isTailscaleControlUrl(null)).toBe(true);
    expect(isTailscaleControlUrl("https://controlplane.tailscale.com/")).toBe(true);
    expect(isTailscaleControlUrl("https://hs.example.com")).toBe(false);
    expect(TAILNET_ENV.whoisSocket).toBe("TESSERACT_TAILNET_WHOIS_SOCKET");
    expect(CLAIM_SERVICE_PORTS).toEqual({ sandbox: 7700, "host-shell": 7701, "host-workspace": 7702 });
  });
});

describe("claim request modes", () => {
  test("empty bodies and mode tailnet ask for tailnet pairing", () => {
    for (const body of [undefined, null, "", {}, { mode: "tailnet" }]) expect(parseClaimRequest(body)).toEqual({ mode: "tailnet" });
    expect(parseClaimRequest({ assertion: "a.b.c" })).toEqual({ mode: "assertion", assertion: "a.b.c" });
    expect(parseClaimRequest({ mode: "other" })).toBeNull();
    expect(parseClaimRequest([])).toBeNull();
    expect(parseClaimRequest({ assertion: "" })).toBeNull();
  });
});

describe("service health", () => {
  const common = { ok: true, version: "0.1.5", protocolVersion: PROTOCOL_VERSION };
  test("recognises each controller role, old and new", () => {
    expect(describeServiceHealth({ ...common, sandboxId: "sbx", runtime: "sandbox", service: "sandbox", name: "Kevin's sandbox" })).toEqual({ service: "sandbox", name: "Kevin's sandbox", version: "0.1.5", sandboxId: "sbx" });
    expect(describeServiceHealth({ ...common, sandboxId: "sbx" })?.service).toBe("sandbox");
    expect(describeServiceHealth({ ...common, sandboxId: "pc", runtime: "host" })?.service).toBe("host-workspace");
    expect(describeServiceHealth({ ...common, service: "host-shell", hostId: "pc" })).toEqual({ service: "host-shell", name: "pc", version: "0.1.5" });
    expect(describeServiceHealth({ ...common })).toBeNull();
    expect(describeServiceHealth({ ok: true, protocolVersion: 99, version: "1", sandboxId: "x" })).toBeNull();
    expect(describeServiceHealth("nope")).toBeNull();
  });

  test("links a host workspace to the sandbox on the same computer", () => {
    expect(describeServiceHealth({ ...common, sandboxId: "pc", runtime: "host", service: "host-workspace", name: "pc", localSandbox: "pc-sandbox" })).toEqual({
      service: "host-workspace",
      name: "pc",
      version: "0.1.5",
      localSandbox: "pc-sandbox",
    });
    expect(describeServiceHealth({ ...common, sandboxId: "pc", runtime: "host", localSandbox: "  " })).not.toHaveProperty("localSandbox");
    expect(HealthSchema.parse({ ...common, sandboxId: "pc", runtime: "host", localSandbox: "pc-sandbox" }).localSandbox).toBe("pc-sandbox");
  });

  test("health schemas carry the optional fields", () => {
    expect(HealthSchema.parse({ ...common, sandboxId: "sbx", service: "host-workspace", name: "pc" }).service).toBe("host-workspace");
    expect(HealthSchema.safeParse({ ...common, sandboxId: "sbx", service: "toaster" }).success).toBe(false);
    expect(HostHealthSchema.parse({ ...common, service: "host-shell", hostId: "pc", name: "Kevin's PC" }).name).toBe("Kevin's PC");
  });
});
