import type { Identity, TailnetNode, TailscaleUser } from "@tesseract/protocol";
import type { Config } from "../config";
import type { Logger } from "../core/logger";

export type TailscaleFetch = (path: string, signal: AbortSignal, init?: RequestInit) => Promise<Response>;

export type IdentityOptions = {
  fetch?: TailscaleFetch;
  timeoutMs?: number;
  statusTtlMs?: number;
};

export type IdentityRequest = {
  headers: Headers;
  remote: { address: string; port: number } | null;
};

type Json = Record<string, unknown>;

type TailscaleStatus = {
  tailnet: string | null;
  owner: TailscaleUser | null;
  node: TailnetNode | null;
  users: TailscaleUser[];
};

type Whois = { user: TailscaleUser | null; node: TailnetNode | null };

const LOCALAPI_HOST = "http://local-tailscaled.sock";
const DEFAULT_TIMEOUT_MS = 1_500;
const DEFAULT_STATUS_TTL_MS = 30_000;
const WHOIS_CACHE_LIMIT = 64;
const SERVE_LOGIN_HEADER = "Tailscale-User-Login";
const SERVE_NAME_HEADER = "Tailscale-User-Name";
const SERVE_PICTURE_HEADER = "Tailscale-User-Profile-Pic";
const ENCODED_WORD = /^=\?utf-8\?q\?(.*)\?=$/i;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
const stripDot = (value: string | null) => (value?.endsWith(".") ? value.slice(0, -1) : value) || null;

export function unixSocketFetch(socket: string): TailscaleFetch {
  return (path, signal, init = {}) =>
    fetch(`${LOCALAPI_HOST}${path}`, {
      ...init,
      unix: socket,
      signal,
      headers: { ...(init.headers as Record<string, string> | undefined), "Sec-Tailscale": "localapi" },
    } as RequestInit);
}

/** Runs a CLI with argv, returning its exit status and stdout. */
export type CliRunner = (argv: string[], signal: AbortSignal) => Promise<{ ok: boolean; stdout: string }>;

/** `tailscale whois` takes a bare `ip[:port]` / `[ipv6]:port`; anything else (an option, say) is refused. */
const WHOIS_ARG = /^[0-9a-f.:[\]]+$/i;
/** How long the CLI may take (it starts a process and asks the Tailscale app): longer than a socket round trip. */
export const TAILSCALE_CLI_TIMEOUT_MS = 5_000;

const runCli: CliRunner = async (argv, signal) => {
  try {
    const proc = Bun.spawn(argv, { stdout: "pipe", stderr: "ignore", stdin: "ignore", signal });
    const [stdout, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    return { ok: code === 0, stdout };
  } catch {
    return { ok: false, stdout: "" };
  }
};

/**
 * A `TailscaleFetch` answering the LocalAPI status and whois reads with the Tailscale CLI (`status --json`,
 * `whois --json <addr>` print the same JSON), for the macOS app and Windows, whose LocalAPI has no unix socket.
 */
export function tailscaleCliFetch(bin: string, run: CliRunner = runCli): TailscaleFetch {
  return async (path, signal) => {
    const url = new URL(path, LOCALAPI_HOST);
    let args: string[] | null = null;
    if (url.pathname === "/localapi/v0/status") args = ["status", "--json"];
    else if (url.pathname === "/localapi/v0/whois") {
      const addr = url.searchParams.get("addr") ?? "";
      if (WHOIS_ARG.test(addr)) args = ["whois", "--json", addr];
    }
    if (!args) return new Response("not supported by the tailscale CLI", { status: 404 });
    const result = await run([bin, ...args], signal);
    if (!result.ok) return new Response("tailscale CLI failed", { status: 502 });
    try {
      return Response.json(JSON.parse(result.stdout) as unknown);
    } catch {
      return new Response("tailscale CLI printed no JSON", { status: 502 });
    }
  };
}

/** The LocalAPI of a `TailnetClaimConfig`-like source: the system CLI when set, else the unix socket. */
export function tailscaleFetchFor(source: { socket: string; cli: string | null }): TailscaleFetch {
  return source.cli ? tailscaleCliFetch(source.cli) : unixSocketFetch(source.socket);
}

export function mapUserProfile(value: unknown): TailscaleUser | null {
  if (!isObject(value)) return null;
  const loginName = text(value.LoginName);
  if (loginName === null) return null;
  const id = value.ID;
  return {
    id: typeof id === "number" || typeof id === "string" ? String(id) : loginName,
    loginName,
    displayName: text(value.DisplayName) ?? loginName,
    profilePicUrl: text(value.ProfilePicURL),
  };
}

const bareIp = (address: unknown) => (typeof address === "string" ? address.replace(/\/\d+$/, "") : null);

function ipList(value: unknown): string[] {
  return Array.isArray(value) ? value.map(bareIp).filter((ip): ip is string => ip !== null) : [];
}

/** A `PeerStatus` from `/localapi/v0/status`. */
export function mapPeerStatus(value: unknown): TailnetNode | null {
  if (!isObject(value)) return null;
  const dnsName = stripDot(text(value.DNSName));
  const hostName = text(value.HostName) ?? dnsName?.split(".")[0] ?? null;
  if (hostName === null) return null;
  return {
    hostName,
    dnsName,
    os: text(value.OS),
    tailscaleIps: ipList(value.TailscaleIPs),
    online: value.Online === true,
  };
}

/** A `tailcfg.Node` from `/localapi/v0/whois`. */
export function mapWhoisNode(value: unknown): TailnetNode | null {
  if (!isObject(value)) return null;
  const hostinfo = isObject(value.Hostinfo) ? value.Hostinfo : {};
  const dnsName = stripDot(text(value.Name));
  const hostName = text(hostinfo.Hostname) ?? text(value.ComputedName) ?? dnsName?.split(".")[0] ?? null;
  if (hostName === null) return null;
  return {
    hostName,
    dnsName,
    os: text(hostinfo.OS),
    tailscaleIps: ipList(value.Addresses),
    online: value.Online !== false,
  };
}

export function mapStatus(value: unknown): TailscaleStatus | null {
  if (!isObject(value)) return null;
  const self = isObject(value.Self) ? value.Self : null;
  const users = isObject(value.User) ? value.User : {};
  const tailnet = isObject(value.CurrentTailnet) ? text(value.CurrentTailnet.MagicDNSSuffix) : null;
  return {
    tailnet: stripDot(tailnet ?? text(value.MagicDNSSuffix)),
    owner: self ? mapUserProfile(users[String(self.UserID)]) : null,
    node: mapPeerStatus(self),
    users: Object.values(users)
      .map(mapUserProfile)
      .filter((user): user is TailscaleUser => user !== null),
  };
}

/** Tailscale sends non-ASCII header values as an RFC 2047 `=?utf-8?q?…?=` word. */
export function decodeHeaderValue(value: string | null): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  const match = ENCODED_WORD.exec(raw);
  if (!match) return raw;
  const bytes: number[] = [];
  const encoded = match[1] ?? "";
  for (let index = 0; index < encoded.length; index++) {
    const char = encoded[index] ?? "";
    const hex = encoded.slice(index + 1, index + 3);
    if (char === "=" && /^[0-9a-f]{2}$/i.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      index += 2;
    } else {
      bytes.push(char === "_" ? 0x20 : char.charCodeAt(0));
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes)).trim() || null;
}

export function normalizeAddress(address: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  return mapped?.[1] ?? address;
}

export function isLoopback(address: string): boolean {
  const ip = normalizeAddress(address);
  return ip === "::1" || /^127\./.test(ip);
}

export function whoisAddr(remote: { address: string; port: number }): string {
  const ip = normalizeAddress(remote.address);
  return ip.includes(":") ? `[${ip}]:${remote.port}` : `${ip}:${remote.port}`;
}

export class IdentityService {
  private readonly fetcher: TailscaleFetch;
  private readonly timeoutMs: number;
  private readonly statusTtlMs: number;
  private status: { at: number; value: Promise<TailscaleStatus | null> } | null = null;
  private readonly whoisCache = new Map<string, { at: number; value: Whois | null }>();

  constructor(
    private readonly config: Config,
    private readonly logger: Logger,
    options: IdentityOptions = {},
  ) {
    const cli = options.fetch ? null : config.tailnet.cli;
    this.fetcher = options.fetch ?? tailscaleFetchFor({ socket: config.tailscaleSocket, cli });
    this.timeoutMs = options.timeoutMs ?? (cli ? TAILSCALE_CLI_TIMEOUT_MS : DEFAULT_TIMEOUT_MS);
    this.statusTtlMs = options.statusTtlMs ?? DEFAULT_STATUS_TTL_MS;
  }

  async identity(request: IdentityRequest): Promise<Identity> {
    // No serve on the Tesseract Network or behind the embedded node's proxies: a peer's request arrives from loopback too and could carry the headers.
    const trustServe = this.config.netDomain === null && this.config.tailnetWhoisSocket === null && request.remote !== null && isLoopback(request.remote.address);
    const serveViewer = trustServe ? this.serveViewer(request.headers) : null;
    const status = await this.localStatus();
    let viewer: TailscaleUser | null = null;
    let viewerNode: TailnetNode | null = null;
    let source: Identity["tailscale"]["source"] = "none";

    if (serveViewer) {
      const known = status?.users.find((user) => user.loginName === serveViewer.loginName);
      viewer = { ...serveViewer, id: known?.id ?? serveViewer.id, profilePicUrl: serveViewer.profilePicUrl ?? known?.profilePicUrl ?? null };
      source = "serve";
    } else if (status && request.remote) {
      // Loopback too: a userspace tailscaled (the tailscale/tesseract-net sidecars) proxies inbound tailnet TCP from
      // 127.0.0.1, and whois resolves that ip:port through its proxy map. Plain local callers get a 404 there.
      const whois = await this.whois(request.remote);
      if (whois?.user) {
        viewer = whois.user;
        viewerNode = whois.node;
        source = "localapi";
      }
    }

    return {
      sandboxId: this.config.sandboxId,
      tailscale: {
        available: status !== null || serveViewer !== null,
        source,
        tailnet: status?.tailnet ?? null,
        viewer,
        viewerNode,
        owner: status?.owner ?? null,
        node: status?.node ?? null,
      },
    };
  }

  /**
   * This sandbox's own tailnet node from the LocalAPI. Without the LocalAPI, on the Tesseract Network
   * (`TESSERACT_NET_DOMAIN`) it is the node the compose file named `<sandboxId>.<netDomain>`, with no known IPs;
   * otherwise null.
   */
  async selfNode(): Promise<TailnetNode | null> {
    const status = await this.localStatus();
    const node = status?.node ?? null;
    const suffix = status?.tailnet ?? this.config.netDomain;
    if (node) return node.dnsName || !suffix ? node : { ...node, dnsName: `${node.hostName.toLowerCase()}.${suffix}` };
    if (!this.config.netDomain) return null;
    const hostName = this.config.sandboxId.toLowerCase();
    return { hostName, dnsName: `${hostName}.${this.config.netDomain}`, os: "linux", tailscaleIps: [], online: true };
  }

  private serveViewer(headers: Headers): TailscaleUser | null {
    const loginName = decodeHeaderValue(headers.get(SERVE_LOGIN_HEADER));
    if (loginName === null) return null;
    return {
      id: loginName,
      loginName,
      displayName: decodeHeaderValue(headers.get(SERVE_NAME_HEADER)) ?? loginName,
      profilePicUrl: decodeHeaderValue(headers.get(SERVE_PICTURE_HEADER)),
    };
  }

  private localStatus(): Promise<TailscaleStatus | null> {
    const now = Date.now();
    if (this.status && now - this.status.at < this.statusTtlMs) return this.status.value;
    const value = this.get("/localapi/v0/status").then(mapStatus);
    this.status = { at: now, value };
    void value.then((result) => {
      if (result === null && this.status?.value === value) this.status = null;
    });
    return value;
  }

  private async whois(remote: { address: string; port: number }): Promise<Whois | null> {
    const now = Date.now();
    const ip = normalizeAddress(remote.address);
    // A loopback address stands for whichever peer the proxied connection came from: only ip:port identifies it.
    const cacheable = !isLoopback(ip);
    const cached = cacheable ? this.whoisCache.get(ip) : undefined;
    if (cached && now - cached.at < this.statusTtlMs) return cached.value;
    const body = await this.get(`/localapi/v0/whois?addr=${encodeURIComponent(whoisAddr(remote))}&proto=tcp`);
    const value = isObject(body) ? { user: mapUserProfile(body.UserProfile), node: mapWhoisNode(body.Node) } : null;
    if (!cacheable) return value;
    if (this.whoisCache.size >= WHOIS_CACHE_LIMIT) this.whoisCache.clear();
    this.whoisCache.set(ip, { at: now, value });
    return value;
  }

  private async get(path: string): Promise<unknown> {
    try {
      const response = await this.fetcher(path, AbortSignal.timeout(this.timeoutMs));
      if (!response.ok) {
        await response.body?.cancel();
        this.logger.debug("tailscale LocalAPI request failed", { path, status: response.status });
        return null;
      }
      return (await response.json()) as unknown;
    } catch (error) {
      this.logger.debug("tailscale LocalAPI unreachable", { path, error });
      return null;
    }
  }
}
