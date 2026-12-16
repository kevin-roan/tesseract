import { isTailscaleControlUrl, type TailnetPeer, type TailnetStatus } from "@tesseract/protocol";

import type { TailnetConfig } from "../store/tailnet-config-storage";

/** The node signs in on Tailscale's control plane (ADR 0017), not on a self-hosted Headscale. */
export function isTailscaleConfig(config: TailnetConfig | null | undefined): config is TailnetConfig {
  return config != null && isTailscaleControlUrl(config.loginServer);
}

/** Online, untagged peers of the user the node is signed in as: the user's own devices. */
export function ownPeers(status: TailnetStatus | null): TailnetPeer[] {
  const owner = status?.state === "running" ? status.selfUser?.loginName : null;
  if (!owner) return [];
  return status!.peers.filter((peer) => peer.online && !peer.tags?.length && peer.userLoginName === owner && Boolean(peer.id));
}

const trimDot = (name: string): string => name.trim().replace(/\.+$/, "").toLowerCase();

/**
 * The address the phone reaches a peer at: its MagicDNS name when it is under the tailnet's suffix (the forwarder only
 * recognises those), else its first IPv4 (always in 100.64.0.0/10).
 */
export function peerHost(peer: Pick<TailnetPeer, "dnsName" | "ips">, suffix: string | null): string | null {
  const name = peer.dnsName ? trimDot(peer.dnsName) : "";
  const domain = suffix ? trimDot(suffix) : "";
  if (name && domain && name.endsWith(`.${domain}`)) return name;
  return peer.ips.find((ip) => !ip.includes(":")) ?? null;
}

/** The peer a host name or address belongs to (a saved computer's base URL host). */
export function peerForHost<T extends Pick<TailnetPeer, "dnsName" | "ips">>(peers: readonly T[], host: string): T | null {
  const wanted = trimDot(host);
  return peers.find((peer) => (peer.dnsName !== null && trimDot(peer.dnsName) === wanted) || peer.ips.includes(wanted)) ?? null;
}
