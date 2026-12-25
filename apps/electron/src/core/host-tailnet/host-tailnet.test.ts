import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import type { ChildProcess } from "node:child_process";
import type { TailnetStatus } from "@tesseract/protocol";
import { afterEach, describe, expect, it } from "vitest";
import {
  backoffMs,
  hostTailnetEnabled,
  hostTailnetEnv,
  hostTailnetHostname,
  nodeDnsName,
  nodeLogin,
  parseProxyLine,
  parseReceivedLine,
  parseStatusLine,
  tailnetBinaryPath,
  tailnetHostnameOf,
  tailnetUpArgs,
  whoisSocketPath,
} from "./model";
import { HostTailnetSupervisor, type SupervisorState } from "./supervisor";

const KEY = { authKey: "hskey-1", loginServer: "https://net.example", magicDnsSuffix: "tesseract.internal", hostname: "pc-host", tags: [], expiresAt: "2026-11-08T11:00:00.000Z" };

function status(state: TailnetStatus["state"], extra: Partial<TailnetStatus> = {}): TailnetStatus {
  return { state, hostName: "pc-host", dnsName: null, ips: [], magicDnsSuffix: null, loginServer: null, error: null, peers: [], ...extra };
}

class FakeChild extends EventEmitter {
  stdin = new PassThrough();
  stdout = new PassThrough();
  stderr = new PassThrough();
  input: string[] = [];
  constructor() {
    super();
    this.stdin.on("data", (chunk: Buffer) => {
      const text = chunk.toString();
      this.input.push(text);
      if (text === "logout\n") this.exit(0);
    });
  }
  exitCode: number | null = null;
  signalCode: NodeJS.Signals | null = null;
  signals: string[] = [];
  kill(signal: NodeJS.Signals = "SIGTERM"): boolean {
    this.signals.push(signal);
    this.exit(null, signal);
    return true;
  }
  exit(code: number | null, signal: NodeJS.Signals | null = null): void {
    if (this.exitCode !== null || this.signalCode !== null) return;
    this.exitCode = code;
    this.signalCode = signal;
    this.emit("close", code, signal);
  }
  print(value: TailnetStatus | string): void {
    this.stdout.write(`${typeof value === "string" ? value : JSON.stringify(value)}\n`);
  }
  log(line: string): void {
    this.stderr.write(`${line}\n`);
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

let dir = "";
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

function setup(options: { keyError?: Error; account?: boolean } = {}) {
  dir = mkdtempSync(join(tmpdir(), "tailnet-"));
  const children: FakeChild[] = [];
  const spawned: string[][] = [];
  const keys: string[] = [];
  const retries: { ms: number; run(): void }[] = [];
  const states: SupervisorState[] = [];
  const stateDir = join(dir, "tailnet");
  const supervisor = new HostTailnetSupervisor({
    binary: () => "/bin/tesseract-tailnet",
    exists: () => true,
    stateDir,
    metaFile: join(dir, "tailnet.json"),
    account: () => options.account ?? true,
    whoisSocket: "/data/tailnet-whois.sock",
    taildropDir: "/home/me/Downloads/Tesseract",
    deviceKey: async (hostname) => {
      keys.push(hostname);
      if (options.keyError) throw options.keyError;
      return KEY;
    },
    onChange: (state) => states.push(state),
    spawn: (_file, args) => {
      spawned.push([...args]);
      const child = new FakeChild();
      children.push(child);
      return child as unknown as ChildProcess;
    },
    schedule: (run, ms) => {
      retries.push({ ms, run });
      return () => undefined;
    },
  });
  const joinState = () => {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(join(stateDir, "tailscaled.state"), "{}");
  };
  return { supervisor, children, spawned, keys, retries, states, joinState };
}

describe("host tailnet model", () => {
  it("finds the bundled binary and the checkout build", () => {
    expect(tailnetBinaryPath({ packaged: true, resourcesPath: "/opt/T/resources", repoRoot: null, platform: "linux", arch: "x64" })).toBe("/opt/T/resources/bin/tesseract-tailnet");
    expect(tailnetBinaryPath({ packaged: false, resourcesPath: null, repoRoot: "/repo", platform: "darwin", arch: "arm64" })).toBe(
      "/repo/apps/electron/resources/bin/mac-arm64/tesseract-tailnet",
    );
    expect(tailnetBinaryPath({ packaged: true, resourcesPath: "C:\\T", repoRoot: null, platform: "win32", arch: "x64" })).toMatch(/tesseract-tailnet\.exe$/);
    expect(tailnetBinaryPath({ packaged: false, resourcesPath: null, repoRoot: null, platform: "linux", arch: "x64" })).toBeNull();
  });

  it("derives a valid <computer>-host name", () => {
    expect(hostTailnetHostname("Kevins-MacBook-Pro.local")).toBe("kevins-macbook-pro-host");
    expect(hostTailnetHostname("DESKTOP_42")).toBe("desktop-42-host");
    expect(hostTailnetHostname("---")).toBe("tesseract-host");
    expect(hostTailnetHostname("a".repeat(80))).toHaveLength(63);
  });

  it("builds the up command with both serves and the key only when given", () => {
    expect(tailnetUpArgs({ stateDir: "/s", loginServer: "https://net.example", authKey: "k", hostname: "pc-host" })).toEqual([
      "up", "--state-dir", "/s", "--login-server", "https://net.example", "--auth-key", "k", "--hostname", "pc-host",
      "--serve", "7701=127.0.0.1:7701", "--serve", "7702=127.0.0.1:7702",
    ]);
    expect(tailnetUpArgs({ stateDir: "/s", loginServer: "u", authKey: null, hostname: "h" })).not.toContain("--auth-key");
  });

  it("uses Tailscale without a login server and adds the whois socket and Taildrop folder", () => {
    const args = tailnetUpArgs({ stateDir: "/s", loginServer: null, authKey: null, hostname: "h", whoisSocket: "/w.sock", taildropDir: "/dl" });
    expect(args).not.toContain("--login-server");
    expect(args.slice(-4)).toEqual(["--whois-socket", "/w.sock", "--taildrop-dir", "/dl"]);
    expect(whoisSocketPath("/data", "linux")).toBe("/data/tailnet-whois.sock");
    expect(whoisSocketPath("C:\\data", "win32")).toBeNull();
    expect(parseReceivedLine("taildrop: received /dl/photo (1).jpg")).toBe("/dl/photo (1).jpg");
    expect(parseReceivedLine("taildrop: something else")).toBeNull();
  });

  it("reads the port of --proxy", () => {
    expect(parseProxyLine("proxy: 127.0.0.1:41234")).toBe(41234);
    expect(parseProxyLine("proxy: 0.0.0.0:41234")).toBeNull();
  });

  it("reports the login URL only while a sign-in is needed", () => {
    const user = { loginName: "me@example.com", displayName: "Me" };
    expect(nodeLogin(null)).toEqual({ authUrl: null, user: null, keyExpiry: null });
    expect(nodeLogin(status("needs_login", { authUrl: "https://login.tailscale.com/a/1" })).authUrl).toBe("https://login.tailscale.com/a/1");
    expect(nodeLogin(status("running", { authUrl: "https://login.tailscale.com/a/1", selfUser: user, keyExpiry: "2027-05-01T00:00:00Z" }))).toEqual({
      authUrl: null,
      user,
      keyExpiry: "2027-05-01T00:00:00Z",
    });
  });

  it("parses status lines and ignores noise", () => {
    expect(parseStatusLine(JSON.stringify(status("running")))).toEqual(status("running"));
    expect(parseStatusLine("2026/11/08 logtail started")).toBeNull();
    expect(parseStatusLine('{"state":"weird"}')).toBeNull();
  });

  it("resolves the mode, backoff, names and env", () => {
    expect(hostTailnetEnabled("auto", false)).toBe(true);
    expect(hostTailnetEnabled("auto", true)).toBe(false);
    expect(hostTailnetEnabled("on", true)).toBe(true);
    expect(hostTailnetEnabled("off", false)).toBe(false);
    expect(hostTailnetEnabled("auto", false, false)).toBe(false);
    expect(hostTailnetEnabled("auto", true, true)).toBe(false);
    expect(hostTailnetEnabled("on", false, false)).toBe(true);
    expect(hostTailnetEnabled("off", false, true)).toBe(false);
    expect([0, 1, 4, 9].map(backoffMs)).toEqual([1_000, 2_000, 30_000, 30_000]);
    expect(nodeDnsName("pc-host", "tesseract.internal.", null)).toBe("pc-host.tesseract.internal");
    expect(nodeDnsName("pc-host", "x", status("running", { dnsName: "pc-host-1.x." }))).toBe("pc-host-1.x");
    expect(nodeDnsName("pc-host", null, null)).toBeNull();
    expect(hostTailnetEnv(null)).toEqual({});
    expect(hostTailnetEnv({ shell: "http://h.tail1.ts.net:7701", workspace: "http://h.tail1.ts.net:7702" }, null, "/w.sock", "/dl/Tesseract")).toEqual({
      TESSERACT_HOST_SHELL_BIND: "127.0.0.1",
      TESSERACT_HOST_SHELL_PUBLIC_URL: "http://h.tail1.ts.net:7701",
      TESSERACT_HOST_WORKSPACE_BIND: "127.0.0.1",
      TESSERACT_HOST_WORKSPACE_PUBLIC_URL: "http://h.tail1.ts.net:7702",
      TESSERACT_TAILNET_HOSTNAME: "h",
      TESSERACT_TAILNET_WHOIS_SOCKET: "/w.sock",
      TESSERACT_TAILDROP_DIR: "/dl/Tesseract",
    });
  });

  it("adds the claim env (owner, issuer, pinned keys, own hostname) when signed in", () => {
    const urls = { shell: "http://PC-Host-1.tesseract.internal:7701", workspace: "http://pc-host-1.tesseract.internal:7702" };
    const keys = { keys: [{ kid: "0123456789abcdef", alg: "EdDSA" as const, publicKey: "A".repeat(43) }] };
    expect(tailnetHostnameOf(urls.shell)).toBe("pc-host-1");
    expect(tailnetHostnameOf("not a url")).toBeNull();
    expect(hostTailnetEnv(urls, { accountId: "acc1", accountUrl: "https://account.example", keys })).toMatchObject({
      TESSERACT_TAILNET_HOSTNAME: "pc-host-1",
      TESSERACT_ACCOUNT_ID: "acc1",
      TESSERACT_ACCOUNT_URL: "https://account.example",
      TESSERACT_ACCOUNT_KEYS: JSON.stringify(keys),
    });
    expect(hostTailnetEnv(urls, { accountId: "acc1", accountUrl: "https://account.example", keys: null }).TESSERACT_ACCOUNT_KEYS).toBeUndefined();
    expect(hostTailnetEnv(null, { accountId: "acc1", accountUrl: "https://account.example", keys })).toEqual({});
  });
});

describe("HostTailnetSupervisor", () => {
  it("joins with a desktop key on the first run and reports the public URLs", async () => {
    const { supervisor, spawned, keys, children } = setup();
    await supervisor.start("pc-host");
    expect(keys).toEqual(["pc-host"]);
    expect(spawned[0]).toContain("--auth-key");
    expect(supervisor.urls()).toEqual({ shell: "http://pc-host.tesseract.internal:7701", workspace: "http://pc-host.tesseract.internal:7702" });
    children[0]!.print("some log line");
    children[0]!.print(status("running", { dnsName: "pc-host.tesseract.internal.", magicDnsSuffix: "tesseract.internal" }));
    await tick();
    expect(supervisor.state()).toMatchObject({ status: "running", error: null });
    expect(supervisor.state().log).toEqual(["some log line"]);
  });

  it("restarts without a key from saved state, with backoff after a crash", async () => {
    const { supervisor, spawned, keys, children, retries, joinState } = setup();
    await supervisor.start("pc-host");
    joinState();
    children[0]!.exit(1);
    expect(supervisor.state().status).toBe("error");
    expect(retries.map((retry) => retry.ms)).toEqual([1_000]);
    retries[0]!.run();
    await tick();
    expect(spawned).toHaveLength(2);
    expect(spawned[1]).not.toContain("--auth-key");
    expect(keys).toHaveLength(1);
    children[1]!.exit(1);
    expect(retries.map((retry) => retry.ms)).toEqual([1_000, 2_000]);
  });

  it("fetches a fresh key when the saved node needs login", async () => {
    const { supervisor, spawned, keys, children, joinState } = setup();
    await supervisor.start("pc-host");
    joinState();
    await supervisor.restart();
    expect(spawned[1]).not.toContain("--auth-key");
    children[1]!.print(status("needs_login"));
    await tick();
    expect(keys).toHaveLength(2);
    expect(spawned[2]).toContain("--auth-key");
    children[2]!.print(status("needs_login", { error: "key expired" }));
    await tick();
    expect(supervisor.state()).toMatchObject({ status: "needs_login", error: "key expired" });
    expect(spawned).toHaveLength(3);
  });

  it("stops with SIGTERM and doesn't restart", async () => {
    const { supervisor, children, retries } = setup();
    await supervisor.start("pc-host");
    await supervisor.stop();
    expect(children[0]!.signals).toEqual(["SIGTERM"]);
    expect(retries).toEqual([]);
    expect(supervisor.state()).toMatchObject({ status: "off", urls: null });
  });

  it("reports a missing binary and a failed key", async () => {
    const missing = new HostTailnetSupervisor({
      binary: () => null,
      account: () => true,
      stateDir: "/nowhere",
      metaFile: "/nowhere.json",
      deviceKey: async () => KEY,
      onChange: () => undefined,
    });
    await missing.start("pc-host");
    expect(missing.state().status).toBe("missing");
    const { supervisor, spawned } = setup({ keyError: new Error("Sign in first") });
    await supervisor.start("pc-host");
    expect(supervisor.state()).toMatchObject({ status: "error", error: "Couldn't get a device key: Sign in first", urls: null });
    expect(spawned).toEqual([]);
  });
});

describe("HostTailnetSupervisor with Tailscale sign-in", () => {
  it("starts without a key or login server and waits on the login URL", async () => {
    const { supervisor, spawned, keys, children } = setup({ account: false });
    await supervisor.start("pc-host");
    expect(keys).toEqual([]);
    expect(spawned[0]).not.toContain("--auth-key");
    expect(spawned[0]).not.toContain("--login-server");
    expect(spawned[0]).toContain("--whois-socket");
    expect(supervisor.urls()).toBeNull();
    children[0]!.print(status("needs_login", { authUrl: "https://login.tailscale.com/a/abc" }));
    await tick();
    expect(supervisor.state()).toMatchObject({ status: "needs_login", error: null });
    expect(supervisor.state().node?.authUrl).toBe("https://login.tailscale.com/a/abc");
    expect(spawned).toHaveLength(1);
    expect(supervisor.login()).toBe(true);
    await tick();
    expect(children[0]!.input).toEqual(["login\n"]);
    children[0]!.print(status("running", { dnsName: "pc-host.tail1.ts.net.", magicDnsSuffix: "tail1.ts.net", selfUser: { loginName: "me@x", displayName: "Me" } }));
    await tick();
    expect(supervisor.state().status).toBe("running");
    expect(supervisor.urls()).toEqual({ shell: "http://pc-host.tail1.ts.net:7701", workspace: "http://pc-host.tail1.ts.net:7702" });
  });

  it("keeps the MagicDNS suffix for the next start and records received files", async () => {
    const { supervisor, children } = setup({ account: false });
    await supervisor.start("pc-host");
    children[0]!.print(status("running", { dnsName: "pc-host.tail1.ts.net.", magicDnsSuffix: "tail1.ts.net" }));
    children[0]!.log("taildrop: received /dl/a.txt");
    children[0]!.log("taildrop: received /dl/b.txt");
    await tick();
    expect(supervisor.state().received).toEqual(["/dl/b.txt", "/dl/a.txt"]);
    await supervisor.restart();
    expect(supervisor.urls()).toEqual({ shell: "http://pc-host.tail1.ts.net:7701", workspace: "http://pc-host.tail1.ts.net:7702" });
  });

  it("keeps the name it joined with until the node is forgotten", async () => {
    const t = setup({ account: false });
    expect(await t.supervisor.joinedHostname()).toBeNull();
    writeFileSync(join(dir, "tailnet.json"), JSON.stringify({ loginServer: null, magicDnsSuffix: "tail1.ts.net", hostname: "mac-2670-host" }));
    expect(await t.supervisor.joinedHostname()).toBeNull();
    t.joinState();
    expect(await t.supervisor.joinedHostname()).toBe("mac-2670-host");
    await t.supervisor.reset();
    expect(await t.supervisor.joinedHostname()).toBeNull();
  });

  it("logs out, forgets the node and starts again waiting for a sign-in", async () => {
    const { supervisor, spawned, children, retries, joinState } = setup({ account: false });
    await supervisor.start("pc-host");
    joinState();
    children[0]!.print(status("running", { dnsName: "pc-host.tail1.ts.net.", magicDnsSuffix: "tail1.ts.net" }));
    await tick();
    await supervisor.logout();
    expect(children[0]!.input).toContain("logout\n");
    expect(retries).toEqual([]);
    expect(spawned).toHaveLength(2);
    expect(supervisor.urls()).toBeNull();
    expect(supervisor.state().status).toBe("starting");
  });

  it("forgets a Headscale node when it moves to Tailscale", async () => {
    let account = true;
    const { supervisor, spawned, joinState } = setup();
    await supervisor.start("pc-host");
    joinState();
    await supervisor.stop();
    account = false;
    const next = new HostTailnetSupervisor({
      binary: () => "/bin/tesseract-tailnet",
      exists: () => true,
      stateDir: join(dir, "tailnet"),
      metaFile: join(dir, "tailnet.json"),
      account: () => account,
      deviceKey: async () => KEY,
      onChange: () => undefined,
      spawn: (_file, args) => {
        spawned.push([...args]);
        return new FakeChild() as unknown as ChildProcess;
      },
    });
    await next.start("pc-host");
    expect(spawned[1]).not.toContain("--login-server");
    expect(existsSync(join(dir, "tailnet", "tailscaled.state"))).toBe(false);
  });
});
