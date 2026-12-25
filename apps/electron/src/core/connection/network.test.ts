import { PROTOCOL_VERSION } from "@tesseract/protocol";
import { describe, expect, it } from "vitest";
import type { TailnetStatus } from "@tesseract/protocol";
import { discoverNetwork, ownPeersFromNode, ownPeersFromStatus, probeNetwork } from "./network";

const status = JSON.stringify({
  BackendState: "Running",
  Self: { UserID: 1 },
  Peer: {
    a: { HostName: "workstation", DNSName: "workstation.tail1234.ts.net.", TailscaleIPs: ["100.64.0.2"], UserID: 1, Online: true },
    b: { HostName: "other", UserID: 2, Online: true, TailscaleIPs: ["100.64.0.3"] },
    c: { HostName: "asleep", UserID: 1, Online: false, TailscaleIPs: ["100.64.0.4"] },
  },
});

const fetchHealth = async (url: string) => {
  const body = url.includes(":7702")
    ? { ok: true, protocolVersion: PROTOCOL_VERSION, version: "1", service: "host-workspace", name: "workstation" }
    : null;
  return new Response(JSON.stringify(body), { status: body ? 200 : 404 });
};

const peer = { hostName: "studio-host", dnsName: "studio-host.tail5678.ts.net", ips: ["100.64.0.9"], os: "macOS", online: true, userLoginName: "me@example.com", tags: [] };
const node: TailnetStatus = {
  state: "running",
  hostName: "pc-host",
  dnsName: "pc-host.tail5678.ts.net",
  ips: [],
  magicDnsSuffix: "tail5678.ts.net",
  loginServer: null,
  error: null,
  selfUser: { loginName: "me@example.com", displayName: "Me" },
  peers: [
    peer,
    { ...peer, dnsName: "asleep.tail5678.ts.net", online: false },
    { ...peer, dnsName: "server.tail5678.ts.net", tags: ["tag:server"], userLoginName: null },
    { ...peer, dnsName: "friend.tail5678.ts.net", userLoginName: "friend@example.com" },
  ],
};

describe("network machines", () => {
  it("keeps the own online peers of the app's node", () => {
    expect(ownPeersFromNode(node).map((item) => item.host)).toEqual(["studio-host.tail5678.ts.net"]);
    expect(ownPeersFromNode({ ...node, state: "needs_login" })).toEqual([]);
    expect(ownPeersFromNode(null)).toEqual([]);
  });

  it("finds machines on the node's tailnet next to this computer's Tailscale, or without it", async () => {
    const answer = { code: 0, stdout: status, stderr: "" };
    const run = (async () => answer) as unknown as Parameters<typeof discoverNetwork>[0]["run"];
    const missing = (async () => Promise.reject(new Error("ENOENT"))) as unknown as typeof run;
    const urls = async (source: typeof run) => (await discoverNetwork({ run: source, env: {}, node }, [], fetchHealth)).map((item) => item.url).sort();
    expect(await urls(run)).toEqual(["http://studio-host.tail5678.ts.net:7702", "http://workstation.tail1234.ts.net:7702"]);
    expect(await urls(missing)).toEqual(["http://studio-host.tail5678.ts.net:7702"]);
  });

  it("keeps the user's own online peers", () => {
    expect(ownPeersFromStatus(status).map((peer) => peer.host)).toEqual(["workstation.tail1234.ts.net"]);
    expect(ownPeersFromStatus("not json")).toEqual([]);
  });

  it("lists the controllers that answer and leaves saved ones out", async () => {
    const peers = ownPeersFromStatus(status);
    const url = "http://workstation.tail1234.ts.net:7702";
    expect(await probeNetwork(peers, [], fetchHealth)).toEqual([{ url, name: "workstation", kind: "computer" }]);
    expect(await probeNetwork(peers, ["http://100.64.0.2:7702"], fetchHealth)).toEqual([]);
  });
});
