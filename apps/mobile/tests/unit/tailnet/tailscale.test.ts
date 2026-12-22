import type { TailnetPeer, TailnetStatus } from "@tesseract/protocol";

import {
  closeTailnetForward,
  disconnectTailnet,
  loginTailnet,
  recoverTailnet,
  resolveTailnetUrl,
  startTailscale,
  waitForLoginStep,
} from "@/features/tailnet";
import { useTailnetStore } from "@/features/tailnet/store/tailnet-store";
import { TAILNET_STOP_TIMEOUT_MS } from "@/features/tailnet/utils/constants";
import { isTailscaleConfig, ownPeers, peerForHost, peerHost } from "@/features/tailnet/utils/mode";

import { __reset as resetSecure } from "../../mocks/expo-secure-store";

const mockStart = jest.fn<Promise<void>, [unknown]>(async () => undefined);
const mockLogin = jest.fn<Promise<void>, []>(async () => undefined);
const mockStatus = jest.fn<Promise<TailnetStatus | null>, []>(async () => null);
const mockForward = jest.fn<Promise<number>, [string, number]>(async () => 41000);
const mockCloseForward = jest.fn<Promise<void>, [string, number]>(async () => undefined);
const mockStop = jest.fn<Promise<void>, []>(async () => undefined);

jest.mock("@/modules/tesseract-tailnet", () => ({
  isTailnetAvailable: () => true,
  start: (options: unknown) => mockStart(options),
  login: () => mockLogin(),
  stop: () => mockStop(),
  logout: () => Promise.resolve(),
  status: () => mockStatus(),
  forward: (host: string, port: number) => mockForward(host, port),
  closeForward: (host: string, port: number) => mockCloseForward(host, port),
  addStatusListener: () => ({ remove: () => undefined }),
}));

const peer = (overrides: Partial<TailnetPeer>): TailnetPeer => ({
  id: "n1",
  hostName: "desk",
  dnsName: "desk.tail1.ts.net.",
  ips: ["100.101.0.1", "fd7a::1"],
  os: "linux",
  online: true,
  userLoginName: "me@example.com",
  tags: [],
  ...overrides,
});

const status = (state: TailnetStatus["state"], extra: Partial<TailnetStatus> = {}): TailnetStatus => ({
  state,
  hostName: "phone",
  dnsName: "phone.tail1.ts.net.",
  ips: ["100.101.0.9"],
  magicDnsSuffix: "tail1.ts.net",
  loginServer: "https://controlplane.tailscale.com",
  error: null,
  peers: [],
  authUrl: null,
  selfUser: state === "running" ? { loginName: "me@example.com", displayName: "Me" } : null,
  ...extra,
});

beforeEach(async () => {
  resetSecure();
  jest.clearAllMocks();
  useTailnetStore.setState({ status: null, config: null, configLoaded: false });
});

describe("tailnet mode helpers", () => {
  it("tells Tailscale's control plane from a self-hosted one", () => {
    expect(isTailscaleConfig({ loginServer: "", hostname: "p", magicDnsSuffix: null })).toBe(true);
    expect(isTailscaleConfig({ loginServer: "https://controlplane.tailscale.com/", hostname: "p", magicDnsSuffix: null })).toBe(true);
    expect(isTailscaleConfig({ loginServer: "https://hs.example.com", hostname: "p", magicDnsSuffix: null })).toBe(false);
    expect(isTailscaleConfig(null)).toBe(false);
  });

  it("keeps online, untagged peers of the signed-in user", () => {
    const peers = [
      peer({ id: "mine" }),
      peer({ id: "offline", online: false }),
      peer({ id: "tagged", tags: ["tag:server"], userLoginName: null }),
      peer({ id: "shared", userLoginName: "friend@example.com" }),
      peer({ id: undefined }),
    ];
    expect(ownPeers(status("running", { peers })).map((entry) => entry.id)).toEqual(["mine"]);
    expect(ownPeers(status("needs_login", { peers }))).toEqual([]);
  });

  it("addresses peers by MagicDNS name, else IPv4, and finds them back from a host", () => {
    expect(peerHost(peer({}), "tail1.ts.net")).toBe("desk.tail1.ts.net");
    expect(peerHost(peer({}), null)).toBe("100.101.0.1");
    expect(peerHost(peer({ dnsName: "desk.other.example." }), "tail1.ts.net")).toBe("100.101.0.1");
    expect(peerHost(peer({ dnsName: null }), "tail1.ts.net")).toBe("100.101.0.1");
    expect(peerHost(peer({ dnsName: null, ips: ["fd7a::1"] }), null)).toBeNull();
    const peers = [peer({ id: "a" }), peer({ id: "b", dnsName: "box.tail1.ts.net.", ips: ["100.101.0.2"] })];
    expect(peerForHost(peers, "BOX.tail1.ts.net")?.id).toBe("b");
    expect(peerForHost(peers, "100.101.0.1")?.id).toBe("a");
    expect(peerForHost(peers, "elsewhere.example.com")).toBeNull();
  });
});

describe("startTailscale", () => {
  it("starts on Tailscale's control plane without an auth key and keeps the hostname on later starts", async () => {
    await startTailscale("devs-iphone-ab12");
    expect(mockStart).toHaveBeenLastCalledWith({ controlUrl: "", authKey: undefined, hostname: "devs-iphone-ab12" });
    expect(useTailnetStore.getState().config).toEqual({ loginServer: "", hostname: "devs-iphone-ab12", magicDnsSuffix: null });

    await startTailscale("other-name");
    expect(mockStart).toHaveBeenLastCalledWith({ controlUrl: "", authKey: undefined, hostname: "devs-iphone-ab12" });
  });

  it("replaces a self-hosted config", async () => {
    useTailnetStore.setState({ config: { loginServer: "https://hs.example.com", hostname: "old", magicDnsSuffix: "tesseract.internal" } });
    await startTailscale("new-name");
    expect(mockStart).toHaveBeenLastCalledWith({ controlUrl: "", authKey: undefined, hostname: "new-name" });
  });

  it("asks the node for a login URL", async () => {
    mockStatus.mockResolvedValueOnce(status("needs_login", { authUrl: "https://login.tailscale.com/a/1" }));
    await loginTailnet();
    expect(mockLogin).toHaveBeenCalled();
    expect(useTailnetStore.getState().status?.authUrl).toBe("https://login.tailscale.com/a/1");
  });
});

describe("waitForLoginStep", () => {
  it("settles on the login URL, on running, or rejects on an error", async () => {
    const pending = waitForLoginStep(1000);
    useTailnetStore.getState().setStatus(status("needs_login"));
    useTailnetStore.getState().setStatus(status("needs_login", { authUrl: "https://login.tailscale.com/a/2" }));
    await expect(pending).resolves.toEqual({ state: "needs_login", authUrl: "https://login.tailscale.com/a/2" });

    useTailnetStore.getState().setStatus(status("running"));
    await expect(waitForLoginStep(1000)).resolves.toEqual({ state: "running" });

    useTailnetStore.getState().setStatus(status("error", { error: "boom" }));
    await expect(waitForLoginStep(1000)).rejects.toThrow("boom");
  });

  it("gives up after the timeout", async () => {
    useTailnetStore.getState().setStatus(status("starting"));
    await expect(waitForLoginStep(10)).rejects.toThrow(/Tailscale/);
  });
});

describe("closeTailnetForward", () => {
  it("closes a forward a probe opened so the next call opens a new one", async () => {
    useTailnetStore.getState().setStatus(status("running"));
    await expect(resolveTailnetUrl("http://desk.tail1.ts.net:7700/v1/health")).resolves.toBe("http://127.0.0.1:41000/v1/health");
    await closeTailnetForward("http://desk.tail1.ts.net:7700");
    expect(mockCloseForward).toHaveBeenCalledWith("desk.tail1.ts.net", 7700);
    await resolveTailnetUrl("http://desk.tail1.ts.net:7700");
    expect(mockForward).toHaveBeenCalledTimes(2);
    await closeTailnetForward("http://example.com:7700");
    expect(mockCloseForward).toHaveBeenCalledTimes(1);
  });

  it("forgets the config on logout", async () => {
    await startTailscale("phone");
    await disconnectTailnet({ logout: true });
    expect(useTailnetStore.getState().config).toBeNull();
  });
});

describe("recoverTailnet", () => {
  it("closes every forward so the next request opens a fresh one", async () => {
    useTailnetStore.getState().setStatus(status("running"));
    mockStatus.mockResolvedValue(status("running"));
    await resolveTailnetUrl("http://desk.tail1.ts.net:7700/v1/health");
    await recoverTailnet();
    expect(mockCloseForward).toHaveBeenCalledWith("desk.tail1.ts.net", 7700);
    expect(mockStart).not.toHaveBeenCalled();
    await resolveTailnetUrl("http://desk.tail1.ts.net:7700/v1/health");
    expect(mockForward).toHaveBeenCalledTimes(2);
  });

  it("starts a node that claims to be running again, so it replaces dead sockets", async () => {
    mockStatus.mockResolvedValue(status("running"));
    await startTailscale("phone");
    mockStart.mockClear();
    mockStop.mockClear();
    await recoverTailnet();
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(mockStop).not.toHaveBeenCalled();
  });

  it("shares one recovery between callers at the same time", async () => {
    await startTailscale("phone");
    mockStart.mockClear();
    await Promise.all([recoverTailnet(), recoverTailnet()]);
    expect(mockStart).toHaveBeenCalledTimes(1);
  });

  it("still starts the node when stopping it never answers", async () => {
    await startTailscale("phone");
    mockStart.mockClear();
    mockStop.mockImplementationOnce(() => new Promise<void>(() => undefined));
    jest.useFakeTimers();
    try {
      const recovery = recoverTailnet({ restart: true });
      await jest.advanceTimersByTimeAsync(TAILNET_STOP_TIMEOUT_MS);
      await recovery;
      expect(mockStart).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("reads the status again instead of trusting a stale one", async () => {
    useTailnetStore.getState().setStatus(status("starting"));
    mockStatus.mockResolvedValue(status("running"));
    await expect(resolveTailnetUrl("http://desk.tail1.ts.net:7700/v1/health")).resolves.toContain("127.0.0.1");
  });

  it("restarts the node when asked", async () => {
    await startTailscale("phone");
    mockStart.mockClear();
    await recoverTailnet({ restart: true });
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockStart).toHaveBeenCalledTimes(1);
  });
});
