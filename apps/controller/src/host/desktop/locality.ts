import { isLoopback, normalizeAddress, unixSocketFetch, whoisAddr, type TailscaleFetch } from "../../services/identity";

export type PeerAddress = { address: string; port: number };

/** Whether a loopback connection is a tailnet peer proxied by the embedded node's raw TCP `--serve`. */
export type ProxiedPeerCheck = (peer: PeerAddress) => Promise<"local" | "peer" | "unknown">;

/** Headers a reverse proxy (`tailscale serve`/Funnel, a local tunnel) adds; a request carrying one came from elsewhere. */
const FORWARDING_HEADERS = [
  "forwarded",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
  "tailscale-user-login",
  "tailscale-user-name",
  "tailscale-user-profile-pic",
  "tailscale-headers-info",
  "tailscale-app-capabilities",
];

const WHOIS_TIMEOUT_MS = 1_500;

/** Asks the embedded tailnet node which peer (if any) stands behind a loopback connection: 404 means none. */
export function embeddedNodeWhois(socket: string, fetcher: TailscaleFetch = unixSocketFetch(socket)): ProxiedPeerCheck {
  return async (peer) => {
    try {
      const addr = whoisAddr({ address: normalizeAddress(peer.address), port: peer.port });
      const response = await fetcher(`/localapi/v0/whois?addr=${encodeURIComponent(addr)}&proto=tcp`, AbortSignal.timeout(WHOIS_TIMEOUT_MS));
      await response.body?.cancel();
      if (response.status === 404) return "local";
      return response.ok ? "peer" : "unknown";
    } catch {
      return "unknown";
    }
  };
}

/**
 * Why a request may not act as the desktop publisher, or null when it comes from a process on this computer.
 * Local means: a loopback peer, or the daemon's own tailnet address (WireGuard pins each peer's source address, so
 * only this node can use it), with no forwarding header, and, behind the embedded node's raw TCP proxy (whose
 * connections also arrive from 127.0.0.1 without headers), a peer the node does not map to a tailnet device.
 */
export async function publisherRefusal(headers: Headers, peer: PeerAddress | null, bind: string, proxied: ProxiedPeerCheck | null): Promise<string | null> {
  if (FORWARDING_HEADERS.some((name) => headers.has(name))) return "The desktop publisher must connect directly, not through a proxy";
  if (!peer) return "The desktop publisher's address is unknown";
  const address = normalizeAddress(peer.address);
  const local = isLoopback(address) || (bind !== "" && address === normalizeAddress(bind));
  if (!local) return "The desktop publisher must run on this computer";
  if (!proxied || !isLoopback(address)) return null;
  const verdict = await proxied(peer);
  if (verdict === "local") return null;
  return verdict === "peer" ? "The desktop publisher must run on this computer" : "Could not verify that the desktop publisher runs on this computer";
}
