import { tokensEqual } from "../auth/token";
import { forbidden, HttpError } from "../core/errors";
import type { HostStateStore } from "./state";

/** What a bearer proved: the host token, or a device token issued by a claim (it stands in for the host token). */
export type HostCredential = { kind: "host" } | { kind: "device"; id: string };

/** Device tokens of the claim flow (ADR 0016). */
export type HostDeviceCredentials = {
  authenticate(token: string): { id: string } | null;
};

const BEARER = /^Bearer\s+(\S+)\s*$/i;

export function bearer(header: string | null): string | null {
  return (header && BEARER.exec(header)?.[1]) || null;
}

export const unauthorized = (message: string) => new HttpError("unauthorized", message);

/** The host token, or a claimed device token, opens every host route. State is re-read per call so `host token --rotate` applies live. */
export class HostAuth {
  constructor(
    private readonly store: HostStateStore,
    private readonly devices: HostDeviceCredentials | null = null,
  ) {}

  /** Throws 401 unless `header` carries the host token or a device token; returns which one. */
  requireToken(header: string | null): HostCredential {
    const { token } = this.store.read();
    const candidate = bearer(header);
    if (candidate && token && tokensEqual(candidate, token)) return { kind: "host" };
    const device = candidate ? this.devices?.authenticate(candidate) : null;
    if (device) return { kind: "device", id: device.id };
    throw unauthorized("Missing or invalid host token");
  }

  /** Throws 401 without a valid token and 403 for a device token: only the host token may do `action`. */
  requireHostToken(header: string | null, action = "manage device tokens"): void {
    if (this.requireToken(header).kind !== "host") throw forbidden(`Only the host token can ${action}`);
  }
}
