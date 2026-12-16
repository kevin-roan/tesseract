import type { Logger } from "../core/logger";
import { mapUserProfile, normalizeAddress, whoisAddr, type TailscaleFetch } from "../services/identity";

/** This controller's own tailnet node; `owner` is null for a tagged node or one that is not logged in. */
export type TailnetSelf = { nodeId: string | null; owner: string | null };

/** Who is on the other end of a tailnet connection; `loginName` is null for a tagged node. */
export type TailnetCaller = { nodeId: string | null; hostName: string | null; loginName: string | null; tags: string[] };

export type TailnetRemote = { address: string; port: number };

/** A tailscaled-compatible LocalAPI: the system tailscaled, a tailscale sidecar, or `tesseract-tailnet --whois-socket`. */
export interface TailnetIdentitySource {
  /** Null when the LocalAPI is unreachable. */
  self(): Promise<TailnetSelf | null>;
  /** Null when the LocalAPI is unreachable or knows no peer at `remote`. */
  whois(remote: TailnetRemote): Promise<TailnetCaller | null>;
}

type Json = Record<string, unknown>;

/** Tailscale's stand-in user for nodes owned by tags. */
export const TAGGED_DEVICES_LOGIN = "tagged-devices";
const DEFAULT_TIMEOUT_MS = 1_500;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
const tags = (value: unknown): string[] => (Array.isArray(value) ? value.filter((tag): tag is string => typeof tag === "string" && tag.length > 0) : []);

function ownerLogin(profile: unknown, nodeTags: string[]): string | null {
  if (nodeTags.length > 0) return null;
  const login = mapUserProfile(profile)?.loginName ?? null;
  return login === TAGGED_DEVICES_LOGIN ? null : login;
}

/** `Self` of `/localapi/v0/status`, with its owner from the `User` map. */
export function tailnetSelfFromStatus(value: unknown): TailnetSelf | null {
  if (!isObject(value)) return null;
  const self = isObject(value.Self) ? value.Self : null;
  if (!self) return { nodeId: null, owner: null };
  const users = isObject(value.User) ? value.User : {};
  const userId = self.UserID;
  const profile = typeof userId === "number" || typeof userId === "string" ? users[String(userId)] : undefined;
  return { nodeId: text(self.ID), owner: ownerLogin(profile, tags(self.Tags)) };
}

/** `/localapi/v0/whois`: `{ Node, UserProfile }`. */
export function tailnetCallerFromWhois(value: unknown): TailnetCaller | null {
  if (!isObject(value) || !isObject(value.Node)) return null;
  const node = value.Node;
  const hostinfo = isObject(node.Hostinfo) ? node.Hostinfo : {};
  const dnsName = text(node.Name)?.replace(/\.$/, "") ?? null;
  const nodeTags = tags(node.Tags);
  return {
    nodeId: text(node.StableID),
    hostName: text(hostinfo.Hostname) ?? text(node.ComputedName) ?? dnsName?.split(".")[0] ?? null,
    loginName: ownerLogin(value.UserProfile, nodeTags),
    tags: nodeTags,
  };
}

export class LocalApiTailnetIdentity implements TailnetIdentitySource {
  constructor(
    private readonly fetcher: TailscaleFetch,
    private readonly logger: Logger,
    private readonly timeoutMs = DEFAULT_TIMEOUT_MS,
  ) {}

  async self(): Promise<TailnetSelf | null> {
    return tailnetSelfFromStatus(await this.get("/localapi/v0/status"));
  }

  async whois(remote: TailnetRemote): Promise<TailnetCaller | null> {
    const addr = whoisAddr({ address: normalizeAddress(remote.address), port: remote.port });
    return tailnetCallerFromWhois(await this.get(`/localapi/v0/whois?addr=${encodeURIComponent(addr)}&proto=tcp`));
  }

  private async get(path: string): Promise<unknown> {
    try {
      const response = await this.fetcher(path, AbortSignal.timeout(this.timeoutMs));
      if (!response.ok) {
        await response.body?.cancel();
        this.logger.debug("tailnet LocalAPI request failed", { path, status: response.status });
        return null;
      }
      return (await response.json()) as unknown;
    } catch (error) {
      this.logger.debug("tailnet LocalAPI unreachable", { path, error });
      return null;
    }
  }
}
