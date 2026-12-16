import { createHash, randomBytes } from "node:crypto";
import { LIMITS, type HostLockStatus, type HostSession } from "@tesseract/protocol";
import { tokensEqual } from "../auth/token";
import { forbidden, HttpError, unavailable } from "../core/errors";
import type { Logger } from "../core/logger";
import type { HostState, HostStateStore } from "./state";

/** What a bearer proved: the host token, or a device token issued by a claim (it stands in for the host token). */
type Credential = { kind: "host"; token: string } | { kind: "device"; id: string };

type StoredSession = { expiresAt: number; credential: Credential; pinSetAt: string };

/** Device tokens of the claim flow (ADR 0016). */
export type HostDeviceCredentials = {
  authenticate(token: string): { id: string } | null;
  has(id: string): boolean;
};

export type HostAuthOptions = {
  now?: () => number;
  sessionTtlMs?: number;
};

const SESSION_BYTES = 32;
const BEARER = /^Bearer\s+(\S+)\s*$/i;

const sessionKey = (session: string) => createHash("sha256").update(session, "utf8").digest("hex");

export function bearer(header: string | null): string | null {
  return (header && BEARER.exec(header)?.[1]) || null;
}

export const unauthorized = (message: string) => new HttpError("unauthorized", message);

function lockoutMs(lockouts: number): number {
  return Math.min(LIMITS.hostLockoutBaseMs * 2 ** lockouts, LIMITS.hostLockoutMaxMs);
}

/** Host token (or a claimed device token) + PIN → short-lived session. State is re-read per call so `host pin` and `host token --rotate` apply live. */
export class HostAuth {
  private readonly sessions = new Map<string, StoredSession>();
  private queue: Promise<unknown> = Promise.resolve();
  private readonly now: () => number;
  private readonly sessionTtlMs: number;

  constructor(
    private readonly store: HostStateStore,
    private readonly logger: Logger,
    options: HostAuthOptions = {},
    private readonly devices: HostDeviceCredentials | null = null,
  ) {
    this.now = options.now ?? Date.now;
    this.sessionTtlMs = options.sessionTtlMs ?? LIMITS.hostSessionTtlMs;
  }

  /** Throws 401 unless `header` carries the host token or a device token. */
  requireToken(header: string | null): HostState {
    return this.authenticate(header).state;
  }

  /** Throws 401 without a valid token and 403 for a device token: only the host token manages device tokens. */
  requireHostToken(header: string | null): HostState {
    const { state, credential } = this.authenticate(header);
    if (credential.kind !== "host") throw forbidden("Only the host token can manage device tokens");
    return state;
  }

  private authenticate(header: string | null): { state: HostState; credential: Credential } {
    const state = this.store.read();
    const candidate = bearer(header);
    if (candidate && state.token && tokensEqual(candidate, state.token)) return { state, credential: { kind: "host", token: state.token } };
    const device = candidate ? this.devices?.authenticate(candidate) : null;
    if (device) return { state, credential: { kind: "device", id: device.id } };
    throw unauthorized("Missing or invalid host token");
  }

  private credentialValid(state: HostState, credential: Credential): boolean {
    return credential.kind === "host" ? state.token === credential.token : (this.devices?.has(credential.id) ?? false);
  }

  /** Throws 401 unless `header` carries a live session issued for the current token and PIN. */
  requireSession(header: string | null): void {
    const candidate = bearer(header);
    const key = candidate ? sessionKey(candidate) : null;
    const session = key ? this.sessions.get(key) : undefined;
    if (!key || !session) throw unauthorized("Missing or expired host session; unlock with the PIN");
    const state = this.store.read();
    const valid = session.expiresAt > this.now() && this.credentialValid(state, session.credential) && state.pinHash !== null && state.pinSetAt === session.pinSetAt;
    if (!valid) {
      this.sessions.delete(key);
      throw unauthorized("Missing or expired host session; unlock with the PIN");
    }
  }

  status(state: HostState = this.store.read()): HostLockStatus {
    const locked = state.lockedUntil !== null && Date.parse(state.lockedUntil) > this.now();
    return {
      pinSet: state.pinHash !== null,
      attemptsLeft: locked ? 0 : Math.max(0, LIMITS.hostPinMaxAttempts - state.failures),
      lockedUntil: locked ? state.lockedUntil : null,
    };
  }

  /** Attempts run one at a time, so parallel requests cannot outpace the lockout. */
  unlock(header: string | null, pin: string, remote: string | null): Promise<HostSession> {
    const attempt = this.queue.then(() => this.tryUnlock(header, pin, remote));
    this.queue = attempt.catch(() => undefined);
    return attempt;
  }

  lock(header: string | null, session: string): void {
    this.requireToken(header);
    this.sessions.delete(sessionKey(session));
  }

  get sessionCount(): number {
    return this.sessions.size;
  }

  private async tryUnlock(header: string | null, pin: string, remote: string | null): Promise<HostSession> {
    const { state, credential } = this.authenticate(header);
    if (!state.pinHash || !state.pinSetAt) throw unavailable("No PIN is set; run tesseract-controller host pin on the host");
    const now = this.now();
    if (state.lockedUntil !== null && Date.parse(state.lockedUntil) > now) {
      throw forbidden(`Too many wrong PINs; try again after ${state.lockedUntil}`);
    }
    if (await Bun.password.verify(pin, state.pinHash)) {
      this.store.update((current) => ({ ...current, failures: 0, lockedUntil: null, lockouts: 0 }));
      return this.issue(credential, state.pinSetAt, now);
    }
    const failures = state.failures + 1;
    if (failures >= LIMITS.hostPinMaxAttempts) {
      const lockedUntil = new Date(now + lockoutMs(state.lockouts)).toISOString();
      this.store.update((current) => ({ ...current, failures: 0, lockedUntil, lockouts: current.lockouts + 1 }));
      this.logger.warn("host shell locked after wrong PINs", { remote, lockedUntil });
      throw forbidden(`Too many wrong PINs; try again after ${lockedUntil}`);
    }
    this.store.update((current) => ({ ...current, failures, lockedUntil: null }));
    const left = LIMITS.hostPinMaxAttempts - failures;
    this.logger.warn("wrong host shell PIN", { remote, attemptsLeft: left });
    throw forbidden(`Wrong PIN (${left} ${left === 1 ? "attempt" : "attempts"} left)`);
  }

  private issue(credential: Credential, pinSetAt: string, now: number): HostSession {
    for (const [key, stored] of this.sessions) if (stored.expiresAt <= now) this.sessions.delete(key);
    const session = randomBytes(SESSION_BYTES).toString("base64url");
    const expiresAt = now + this.sessionTtlMs;
    this.sessions.set(sessionKey(session), { expiresAt, credential, pinSetAt });
    return { session, expiresAt: new Date(expiresAt).toISOString() };
  }
}
