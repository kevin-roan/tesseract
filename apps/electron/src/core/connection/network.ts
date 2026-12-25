import { hostname as osHostname } from "node:os";
import type { FetchLike } from "@tesseract/client";
import {
  CLAIM_SERVICE_PORTS,
  ClaimResponseSchema,
  describeServiceHealth,
  restPaths,
  type ClaimService,
  type ServiceHello,
  type TailnetStatus,
} from "@tesseract/protocol";
import type { ConnectionInput, NetworkMachine } from "../../shared/contracts/connection";
import { hostTailnetHostname } from "../host-tailnet/model";
import type { runCommand } from "../process";
import { NETWORK } from "./constants";

interface StatusNode {
  HostName?: string;
  DNSName?: string;
  TailscaleIPs?: string[];
  UserID?: number;
  Online?: boolean;
  Tags?: string[];
}

export interface NetworkPeer {
  name: string;
  host: string;
  /** Every name and address the peer is reached by, lowercase. */
  aliases: string[];
}

const trimDot = (name: string): string => name.replace(/\.+$/, "").toLowerCase();

/** Online, untagged peers of the user this computer is signed in as, from `tailscale status --json`. */
export function ownPeersFromStatus(stdout: string): NetworkPeer[] {
  let data: { BackendState?: string; Self?: StatusNode | null; Peer?: Record<string, StatusNode> | null };
  try {
    data = JSON.parse(stdout) as typeof data;
  } catch {
    return [];
  }
  const owner = data.Self?.UserID;
  if (data.BackendState !== "Running" || owner === undefined) return [];
  return Object.values(data.Peer ?? {}).flatMap((peer) => {
    if (!peer.Online || peer.Tags?.length || peer.UserID !== owner) return [];
    const dns = trimDot(peer.DNSName ?? "");
    const ips = peer.TailscaleIPs ?? [];
    const host = dns || ips.find((ip) => !ip.includes(":"));
    return host ? [{ name: peer.HostName || host, host, aliases: [host, ...ips.map(trimDot)] }] : [];
  });
}

/** The same for the app's own node, which can be on another tailnet than this computer's Tailscale (ADR 0017). */
export function ownPeersFromNode(node: TailnetStatus | null): NetworkPeer[] {
  const owner = node?.state === "running" ? node.selfUser?.loginName : null;
  if (!node || !owner) return [];
  return node.peers.flatMap((peer) => {
    const host = trimDot(peer.dnsName ?? "");
    if (!host || !peer.online || peer.tags?.length || peer.userLoginName !== owner) return [];
    return [{ name: peer.hostName || host, host, aliases: [host, ...peer.ips.map(trimDot)] }];
  });
}

async function probeService(url: string, fetchImpl: FetchLike): Promise<ServiceHello | null> {
  try {
    const response = await fetchImpl(`${url}${restPaths.health()}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(NETWORK.probeTimeoutMs),
    });
    return response.ok ? describeServiceHealth(JSON.parse(await response.text())) : null;
  } catch {
    return null;
  }
}

function isSaved(peer: NetworkPeer, port: number, saved: readonly string[]): boolean {
  return saved.some((value) => {
    try {
      const url = new URL(value);
      return Number(url.port) === port && peer.aliases.includes(trimDot(url.hostname));
    } catch {
      return false;
    }
  });
}

/**
 * Sandboxes and computers answering on the peers, minus the saved ones. A sandbox that a computer names as its
 * `localSandbox` is left to that computer, as on the phone.
 */
export async function probeNetwork(
  peers: readonly NetworkPeer[],
  saved: readonly string[],
  fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
): Promise<NetworkMachine[]> {
  const jobs = peers.flatMap((peer) =>
    NETWORK.services.map(async (service) => {
      const port = CLAIM_SERVICE_PORTS[service];
      const url = `http://${peer.host}:${port}`;
      const hello = await probeService(url, fetchImpl);
      return hello?.service === service ? { peer, port, url, service: service as ClaimService, hello } : null;
    }),
  );
  const found = (await Promise.all(jobs)).filter((entry) => entry !== null);
  const absorbed = new Set(found.map((entry) => entry.hello.localSandbox).filter(Boolean));
  return found
    .filter((entry) => !(entry.hello.sandboxId && absorbed.has(entry.hello.sandboxId)))
    .filter((entry) => !isSaved(entry.peer, entry.port, saved))
    .map(({ peer, url, service, hello }) => ({
      url,
      name: hello.name !== hello.service ? hello.name : peer.name,
      kind: service === "sandbox" ? ("sandbox" as const) : ("computer" as const),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface NetworkSources {
  run: typeof runCommand;
  env: NodeJS.ProcessEnv;
  /** The app's own node; its peers are reached through `installTailnetDispatcher`. */
  node: TailnetStatus | null;
}

async function systemPeers({ run, env }: NetworkSources): Promise<NetworkPeer[]> {
  const result = await run("tailscale", ["status", "--json"], { timeoutMs: NETWORK.statusTimeoutMs, env }).catch(() => null);
  if (result?.code !== 0) return [];
  const own = hostTailnetHostname(osHostname());
  return ownPeersFromStatus(result.stdout).filter((peer) => peer.name.toLowerCase() !== own);
}

/** Machines on the tailnets this app reaches: its own node's and this computer's Tailscale. */
export async function discoverNetwork(sources: NetworkSources, saved: readonly string[], fetchImpl?: FetchLike): Promise<NetworkMachine[]> {
  const peers = new Map([...(await systemPeers(sources)), ...ownPeersFromNode(sources.node)].map((peer) => [peer.host, peer]));
  return probeNetwork([...peers.values()], saved, fetchImpl);
}

/** Pairs by this computer's tailnet identity (`POST /v1/auth/claim`, ADR 0017). Null when the machine refuses. */
export async function claimNetworkMachine(
  machine: NetworkMachine,
  fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
): Promise<ConnectionInput | null> {
  const response = await fetchImpl(`${machine.url}${restPaths.authClaim()}`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "tailnet" }),
    signal: AbortSignal.timeout(NETWORK.claimTimeoutMs),
  });
  if (!response.ok) return null;
  let body: unknown;
  try {
    body = JSON.parse(await response.text());
  } catch {
    return null;
  }
  const parsed = ClaimResponseSchema.safeParse(body);
  return parsed.success ? { apiUrl: machine.url, token: parsed.data.token, name: parsed.data.name.trim() || machine.name } : null;
}
