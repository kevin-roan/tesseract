const mockNative: Record<string, unknown> = {};

jest.mock("expo-modules-core", () => ({
  requireOptionalNativeModule: () => mockNative,
  NativeModule: class {},
}));

function load() {
  let mod: typeof import("@/modules/tesseract-tailnet") | undefined;
  jest.isolateModules(() => {
    mod = require("@/modules/tesseract-tailnet");
  });
  return mod!;
}

beforeEach(() => {
  for (const key of Object.keys(mockNative)) delete mockNative[key];
  mockNative.isLinked = () => true;
});

describe("tesseract-tailnet bindings", () => {
  it("parses Taildrop lists and skips malformed entries", async () => {
    mockNative.fileTargets = async () => JSON.stringify([{ id: "n1", hostName: "desk", dnsName: null, os: "linux", online: true }]);
    mockNative.waitingFiles = async () => "not json";
    const tailnet = load();
    await expect(tailnet.fileTargets()).resolves.toEqual([{ id: "n1", hostName: "desk", dnsName: null, os: "linux", online: true }]);
    await expect(tailnet.waitingFiles()).resolves.toEqual([]);
  });

  it("passes Taildrop calls through to the native module", async () => {
    const sendFile = jest.fn(async () => undefined);
    const receiveFile = jest.fn(async () => "/data/Taildrop/a.txt");
    Object.assign(mockNative, { sendFile, receiveFile, login: jest.fn(async () => undefined) });
    const tailnet = load();
    await tailnet.sendFile("n1", "content://x/1", "a.txt");
    expect(sendFile).toHaveBeenCalledWith("n1", "content://x/1", "a.txt");
    await expect(tailnet.receiveFile("a.txt")).resolves.toBe("/data/Taildrop/a.txt");
    await expect(tailnet.login()).resolves.toBeUndefined();
  });

  it("posts the tailnet claim natively and parses the reply", async () => {
    const claim = jest.fn(async () => JSON.stringify({ status: 403, body: '{"error":{"code":"wrong_account"}}' }));
    mockNative.claim = claim;
    const tailnet = load();
    await expect(tailnet.claim("desk.tail1.ts.net", 7702)).resolves.toEqual({ status: 403, body: '{"error":{"code":"wrong_account"}}' });
    expect(claim).toHaveBeenCalledWith("desk.tail1.ts.net", 7702);
    mockNative.claim = async () => "nope";
    await expect(load().claim("desk", 7702)).rejects.toThrow(/unreadable/);
  });

  it("rejects with an update hint on a binary without the newer functions", async () => {
    const tailnet = load();
    await expect(tailnet.claim("desk", 7700)).rejects.toThrow(/too old/);
    await expect(tailnet.login()).rejects.toThrow(/too old/);
    await expect(tailnet.sendFile("n1", "file:///a", "a")).rejects.toThrow(/too old/);
  });

  it("rejects when the library is not linked", async () => {
    mockNative.isLinked = () => false;
    const tailnet = load();
    expect(tailnet.isTailnetAvailable()).toBe(false);
    await expect(tailnet.login()).rejects.toThrow(/not available/);
  });

  it("parses the status with the Tailscale fields", () => {
    const tailnet = load();
    const parsed = tailnet.parseTailnetStatus(
      JSON.stringify({
        state: "needs_login",
        hostName: null,
        dnsName: null,
        ips: [],
        magicDnsSuffix: null,
        loginServer: "https://controlplane.tailscale.com",
        error: null,
        peers: [],
        authUrl: "https://login.tailscale.com/a/1",
        selfUser: null,
      }),
    );
    expect(parsed?.authUrl).toBe("https://login.tailscale.com/a/1");
  });
});
