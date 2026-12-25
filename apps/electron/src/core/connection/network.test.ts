import { PROTOCOL_VERSION } from "@tesseract/protocol";
import { describe, expect, it } from "vitest";
import { ownPeersFromStatus, probeNetwork } from "./network";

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

describe("network machines", () => {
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
