import type { TailnetPeer } from "@tesseract/protocol";

import { mapLimited, probePeers, probeService } from "@/features/account-devices/api/probe";

import { jsonResponse } from "../account/fixtures";

jest.mock("@/features/tailnet", () => ({
  ...jest.requireActual("@/features/tailnet/utils/mode"),
  closeTailnetForward: jest.fn(async () => undefined),
  tailnetTransport: { fetch: jest.fn(), WebSocket: jest.fn() },
}));

const health = (extra: object) => ({ ok: true, version: "0.1.5", protocolVersion: 1, ...extra });

const peer = (id: string, dnsName: string | null, ips: string[] = []): TailnetPeer => ({
  id,
  hostName: id,
  dnsName,
  ips,
  os: "linux",
  online: true,
  userLoginName: "me@x",
  tags: [],
});

function hosts(answers: Record<string, unknown>) {
  return jest.fn(async (url: string) => {
    const base = url.replace(/\/v1\/health$/, "");
    if (!(base in answers)) throw new TypeError("Network request failed");
    return jsonResponse(200, answers[base]);
  });
}

describe("probe", () => {
  it("recognises a controller from its health body, and nothing else", async () => {
    const fetch = hosts({ "http://a:7700": health({ sandboxId: "sbx", service: "sandbox", name: "Box" }), "http://b:7700": { hello: true } });
    await expect(probeService("http://a:7700", { fetch })).resolves.toEqual({ service: "sandbox", name: "Box", version: "0.1.5", sandboxId: "sbx" });
    await expect(probeService("http://b:7700", { fetch })).resolves.toBeNull();
    await expect(probeService("http://c:7700", { fetch })).resolves.toBeNull();
  });

  it("times out a silent port", async () => {
    const fetch = jest.fn(
      (_url: string, init?: { signal?: AbortSignal }) =>
        new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted")))),
    );
    await expect(probeService("http://slow:7700", { fetch, timeoutMs: 5 })).resolves.toBeNull();
  });

  it("probes the three ports per peer, keeps peers with a matching controller and releases the empty forwards", async () => {
    const release = jest.fn(async (_url: string) => undefined);
    const fetch = hosts({
      "http://desk.ts.net:7702": health({ sandboxId: "w", runtime: "host" }),
      "http://desk.ts.net:7701": health({ sandboxId: "x", hostId: "desk-host" }),
      "http://100.100.0.5:7700": health({ sandboxId: "sbx" }),
      "http://100.100.0.5:7702": health({ sandboxId: "sbx" }),
    });
    const probes = await probePeers([peer("desk", "desk.ts.net."), peer("box", null, ["100.100.0.5"]), peer("v6", null, ["fd7a::1"])], { fetch, release, suffix: "ts.net" });
    expect(probes.map((probe) => [probe.peer.id, probe.host, probe.services.map((hello) => hello.service)])).toEqual([
      ["desk", "desk.ts.net", ["host-shell", "host-workspace"]],
      ["box", "100.100.0.5", ["sandbox"]],
    ]);
    expect(fetch).toHaveBeenCalledTimes(6);
    expect(release.mock.calls.map(([url]) => url)).toEqual(["http://desk.ts.net:7700", "http://100.100.0.5:7701", "http://100.100.0.5:7702"]);
  });

  it("limits the work in flight and keeps the order", async () => {
    let inFlight = 0;
    let peak = 0;
    const results = await mapLimited([1, 2, 3, 4, 5], 2, async (value) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      inFlight -= 1;
      return value * 10;
    });
    expect(results).toEqual([10, 20, 30, 40, 50]);
    expect(peak).toBe(2);
    await expect(mapLimited([], 3, async () => 1)).resolves.toEqual([]);
  });
});
