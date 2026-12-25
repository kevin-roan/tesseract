import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  ACCOUNT_ROUTES,
  AccountKeysSchema,
  CLAIM_CLOCK_SKEW_SECONDS,
  LIMITS,
  parseClaimRequest,
  parseJson,
  verifyClaimAssertion,
  type AccountKeys,
  type ClaimResponse,
  type ClaimService,
  type ClaimVerifyResult,
  type ControllerDevice,
  type ControllerDeviceList,
  type ParsedClaimRequest,
} from "@tesseract/protocol";
import type { AccountClaimConfig, TailnetClaimConfig } from "../config";
import { badRequest, errorMessage, HttpError, notFound } from "../core/errors";
import type { Logger } from "../core/logger";
import { TAILSCALE_CLI_TIMEOUT_MS, tailscaleFetchFor, type TailscaleFetch } from "../services/identity";
import { RateLimiter } from "./rate-limit";
import { LocalApiTailnetIdentity, type TailnetIdentitySource, type TailnetRemote } from "./tailnet-identity";
import { generateToken } from "./token";

/** A device token as stored: `hash` is the hex SHA-256 of the token, which itself is never kept. */
export type StoredDeviceToken = ControllerDevice & { hash: string };

export interface DeviceTokenStore {
  devices(): StoredDeviceToken[];
  /** Inserts `device`, dropping any token with the same accountId + name + service. */
  saveDevice(device: StoredDeviceToken): void;
  deleteDevice(id: string): boolean;
  touchDevice(id: string, at: string): void;
  /** Remembers `jti` until `expiresAt` (epoch ms) and forgets expired ones; false when `jti` was already used. */
  useJti(jti: string, expiresAt: number, now: number): boolean;
}

export type DeviceClaimsOptions = {
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
  now?: () => number;
  /** Replaces the unix-socket LocalAPI client of tailnet claims (tests). */
  tailnetFetch?: TailscaleFetch;
};

const CLAIMS_PER_MINUTE = 10;
const CLAIM_WINDOW_MS = 60_000;
/** Refetch of `GET /v1/keys` for an unknown `kid`. */
const KEY_REFETCH_MS = 5 * 60_000;
/** Retry while no key could be fetched yet (the tailnet may still be coming up). */
const KEY_RETRY_MS = 30_000;
const KEY_FETCH_TIMEOUT_MS = 10_000;
const TOUCH_INTERVAL_MS = 60_000;
const DEVICE_ID_PREFIX = "dvc_";
const DEVICE_ID_BYTES = 12;
const MAX_CLAIM_BODY_BYTES = 16 * 1024;
/** How long the tailnet owner read from the LocalAPI is trusted before device tokens trigger a refresh. */
const OWNER_REFRESH_MS = 60_000;
/** Account id of tokens issued by tailnet auto-pairing, so they never collide with account-service ids. */
const TAILNET_ACCOUNT_PREFIX = "tailnet:";
const FALLBACK_DEVICE_NAME = "Tailnet device";

export const DEVICE_HASH_PATTERN = /^[a-f0-9]{64}$/;

const tokenHash = (token: string) => createHash("sha256").update(token, "utf8").digest();

const publicDevice = ({ hash: _hash, ...device }: StoredDeviceToken): ControllerDevice => device;

export const tailnetAccountId = (loginName: string) => `${TAILNET_ACCOUNT_PREFIX}${loginName}`;

/** Reads a `POST /v1/auth/claim` body: empty or `{ mode: "tailnet" }` is a tailnet claim, `{ assertion }` an account-service claim. */
export function parseClaimBody(body: string): ParsedClaimRequest {
  if (body.length > MAX_CLAIM_BODY_BYTES) throw badRequest("Request body too large");
  if (!body.trim()) return { mode: "tailnet" };
  const parsed = parseJson(body);
  if (!parsed.ok) throw badRequest(`Request body must be JSON: ${parsed.error.message}`);
  const request = parseClaimRequest(parsed.value);
  if (!request) throw badRequest("Invalid request body: expected { assertion } or { mode: \"tailnet\" }");
  return request;
}

/**
 * `POST /v1/auth/claim` and the per-device tokens it issues.
 * Assertion claims (ADR 0016) need the owner account, issuer URL, this node's hostname and the issuer's keys.
 * Tailnet claims (ADR 0017) need a reachable LocalAPI: the caller gets a token when its tailnet user is the user that
 * owns this controller's node, it is not a tagged node and not this node itself.
 */
/** The system Tailscale CLI on macOS/Windows (slower: a process per read), else the LocalAPI socket. */
function tailnetIdentity(tailnet: TailnetClaimConfig, logger: Logger, fetch?: TailscaleFetch): LocalApiTailnetIdentity {
  if (fetch) return new LocalApiTailnetIdentity(fetch, logger);
  return new LocalApiTailnetIdentity(tailscaleFetchFor(tailnet), logger, tailnet.cli ? TAILSCALE_CLI_TIMEOUT_MS : undefined);
}

export class DeviceClaims {
  private keys: AccountKeys | null;
  private lastFetch = Number.NEGATIVE_INFINITY;
  private fetching: Promise<void> | null = null;
  private readonly limiter: RateLimiter;
  private readonly now: () => number;
  private readonly fetchKeys: (input: string, init?: RequestInit) => Promise<Response>;
  private readonly tailnet: TailnetIdentitySource | null;
  /** The tailnet user that owned this node at the last successful LocalAPI read; null until one succeeded. */
  private tailnetOwner: string | null = null;
  private ownerCheckedAt = Number.NEGATIVE_INFINITY;
  private ownerRefresh: Promise<void> | null = null;

  constructor(
    private readonly config: AccountClaimConfig,
    readonly service: ClaimService,
    /** This daemon's display name: the claim response and `GET /v1/health` report it. */
    readonly name: string,
    private readonly store: DeviceTokenStore,
    private readonly logger: Logger,
    tailnet: TailnetClaimConfig | null,
    options: DeviceClaimsOptions = {},
  ) {
    this.keys = config.keys;
    this.now = options.now ?? Date.now;
    this.fetchKeys = options.fetch ?? ((input, init) => fetch(input, init));
    this.limiter = new RateLimiter(CLAIMS_PER_MINUTE, CLAIM_WINDOW_MS, this.now);
    this.tailnet = tailnet?.autopair ? tailnetIdentity(tailnet, logger, options.tailnetFetch) : null;
  }

  get enabled(): boolean {
    return this.assertionsEnabled || this.tailnet !== null;
  }

  private get assertionsEnabled(): boolean {
    const { accountId, accountUrl, hostname } = this.config;
    return accountId !== null && accountUrl !== null && hostname !== null;
  }

  /** Fetches the issuer's keys in the background when they are not pinned, and reads the tailnet owner. */
  start(): Promise<void> {
    const owner = this.refreshOwner();
    if (!this.assertionsEnabled || this.config.keys !== null) return owner;
    return Promise.all([owner, this.refreshKeys(0)]).then(() => undefined);
  }

  /** Throws unless a claim from `remote` may be attempted now. */
  admit(remote: string | null): void {
    if (!this.enabled) throw new HttpError("claim_disabled", "Claiming is not configured on this controller");
    if (!this.limiter.allow(remote ?? "unknown")) throw new HttpError("rate_limited", "Too many claim attempts; try again in a minute");
  }

  /** `remote` is the TCP peer of the request; tailnet claims identify the caller by it. */
  claim(request: ParsedClaimRequest, remote: TailnetRemote | null): Promise<ClaimResponse> {
    return request.mode === "tailnet" ? this.claimByTailnet(remote) : this.claimByAssertion(request.assertion);
  }

  private async claimByTailnet(remote: TailnetRemote | null): Promise<ClaimResponse> {
    if (!this.tailnet) throw new HttpError("claim_disabled", "Tailnet pairing is turned off on this controller");
    const self = await this.tailnet.self();
    if (!self) throw new HttpError("claim_disabled", "This controller's tailnet identity is not available");
    this.noteOwner(self.owner);
    if (self.owner === null) throw new HttpError("wrong_account", "This controller's tailnet node has no owner (tagged or signed out)");
    const caller = remote ? await this.tailnet.whois(remote) : null;
    if (!caller) {
      this.logger.warn("rejected a tailnet claim from an unknown caller");
      throw new HttpError("wrong_account", "The caller is not a known tailnet device");
    }
    if (caller.tags.length > 0 || caller.loginName === null) {
      this.logger.warn("rejected a tailnet claim from a tagged node", { client: caller.hostName });
      throw new HttpError("wrong_account", "Tagged tailnet devices cannot pair");
    }
    if (caller.nodeId !== null && caller.nodeId === self.nodeId) throw new HttpError("wrong_account", "This controller cannot pair with itself");
    if (caller.loginName !== self.owner) {
      this.logger.warn("rejected a tailnet claim from another user", { client: caller.hostName });
      throw new HttpError("wrong_account", "The caller is signed in to Tailscale with another account");
    }
    const name = (caller.hostName ?? FALLBACK_DEVICE_NAME).slice(0, LIMITS.maxClaimClientNameLength);
    return this.issue(name, tailnetAccountId(caller.loginName));
  }

  private async claimByAssertion(assertion: string): Promise<ClaimResponse> {
    const { accountId, accountUrl, hostname } = this.config;
    if (accountId === null || accountUrl === null || hostname === null) throw new HttpError("claim_disabled", "Claiming is not configured on this controller");
    if (this.keys === null) await this.refreshKeys(KEY_RETRY_MS);
    if (this.keys === null) throw new HttpError("not_configured", "The account service's signing keys are not available yet");
    const expectations = { iss: accountUrl, sub: accountId, aud: hostname, svc: this.service, now: this.now() };
    let result: ClaimVerifyResult = await verifyClaimAssertion(assertion, this.keys, expectations);
    if (!result.ok && result.error.reason === "unknown_kid" && this.config.keys === null) {
      await this.refreshKeys(KEY_REFETCH_MS);
      result = await verifyClaimAssertion(assertion, this.keys ?? { keys: [] }, expectations);
    }
    if (!result.ok) {
      this.logger.warn("rejected a claim", { reason: result.error.reason });
      throw new HttpError(result.error.code, result.error.message);
    }
    const { payload } = result.value;
    const now = this.now();
    if (!this.store.useJti(payload.jti, (payload.exp + CLAIM_CLOCK_SKEW_SECONDS) * 1000, now)) {
      this.logger.warn("rejected a replayed claim", { client: payload.cnm });
      throw new HttpError("assertion_replayed", "This assertion was already used");
    }
    return this.issue(payload.cnm, payload.sub);
  }

  /** Stores a new token for `name`, replacing the one this client had. */
  private issue(name: string, accountId: string): ClaimResponse {
    const now = this.now();
    const token = generateToken();
    const device: StoredDeviceToken = {
      id: `${DEVICE_ID_PREFIX}${randomBytes(DEVICE_ID_BYTES).toString("base64url")}`,
      name,
      accountId,
      service: this.service,
      createdAt: new Date(now).toISOString(),
      lastUsedAt: null,
      hash: tokenHash(token).toString("hex"),
    };
    this.store.saveDevice(device);
    this.logger.info("issued a device token", { device: device.id, client: device.name });
    return { token, deviceId: device.id, name: this.name };
  }

  /** The device a bearer token belongs to, if it is a live device token of the owner account. Compares every hash in constant time. */
  authenticate(token: string): ControllerDevice | null {
    const presented = tokenHash(token);
    let match: StoredDeviceToken | null = null;
    for (const device of this.owned()) {
      if (timingSafeEqual(Buffer.from(device.hash, "hex"), presented) && match === null) match = device;
    }
    if (!match) return null;
    const now = this.now();
    if (match.lastUsedAt === null || now - Date.parse(match.lastUsedAt) >= TOUCH_INTERVAL_MS) {
      const at = new Date(now).toISOString();
      this.store.touchDevice(match.id, at);
      match = { ...match, lastUsedAt: at };
    }
    return publicDevice(match);
  }

  list(): ControllerDeviceList {
    return { devices: this.store.devices().map(publicDevice) };
  }

  /** Ids of the device tokens that work now. Reads the tailnet owner first when that is due, so a new sign-in counts at once. */
  async liveDeviceIds(): Promise<ReadonlySet<string>> {
    if (this.now() - this.ownerCheckedAt >= OWNER_REFRESH_MS || this.ownerRefresh) await this.refreshOwner();
    return new Set(this.owned().map((device) => device.id));
  }

  revoke(id: string): void {
    if (!this.store.deleteDevice(id)) throw notFound(`Device ${id.slice(0, 80)} not found`);
    this.logger.info("revoked a device token", { device: id });
  }

  /**
   * Device tokens count only for the account that owns this daemon now; another sign-in on the computer locks them out.
   * Tailnet tokens stay valid while the owner is not known yet (LocalAPI down, just started), so a restart does not
   * log phones out.
   */
  private owned(): StoredDeviceToken[] {
    const { accountId } = this.config;
    if (this.now() - this.ownerCheckedAt >= OWNER_REFRESH_MS) void this.refreshOwner();
    const owner = this.tailnetOwner === null ? null : tailnetAccountId(this.tailnetOwner);
    const isOwned = (device: StoredDeviceToken) =>
      device.accountId.startsWith(TAILNET_ACCOUNT_PREFIX) ? owner === null || device.accountId === owner : accountId !== null && device.accountId === accountId;
    return this.store.devices().filter((device) => device.service === this.service && DEVICE_HASH_PATTERN.test(device.hash) && isOwned(device));
  }

  private noteOwner(owner: string | null): void {
    this.ownerCheckedAt = this.now();
    if (owner !== null && owner !== this.tailnetOwner) {
      if (this.tailnetOwner !== null) this.logger.info("the tailnet owner of this node changed; earlier tailnet device tokens no longer work");
      this.tailnetOwner = owner;
    }
  }

  private refreshOwner(): Promise<void> {
    const source = this.tailnet;
    if (!source) return Promise.resolve();
    this.ownerCheckedAt = this.now();
    this.ownerRefresh ??= source
      .self()
      .then((self) => {
        if (self) this.noteOwner(self.owner);
      })
      .finally(() => {
        this.ownerRefresh = null;
      });
    return this.ownerRefresh;
  }

  private refreshKeys(minIntervalMs: number): Promise<void> {
    if (this.fetching) return this.fetching;
    const url = this.config.accountUrl;
    const now = this.now();
    if (url === null || now - this.lastFetch < minIntervalMs) return Promise.resolve();
    this.lastFetch = now;
    this.fetching = (async () => {
      try {
        const response = await this.fetchKeys(`${url}${ACCOUNT_ROUTES.keys}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(KEY_FETCH_TIMEOUT_MS) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const parsed = AccountKeysSchema.safeParse(await response.json());
        if (!parsed.success) throw new Error("the response is not AccountKeys");
        this.keys = parsed.data;
        this.logger.info("loaded the account service's signing keys", { keys: parsed.data.keys.length });
      } catch (error) {
        this.logger.warn("could not fetch the account service's signing keys", { url, error: errorMessage(error) });
      } finally {
        this.fetching = null;
      }
    })();
    return this.fetching;
  }
}
