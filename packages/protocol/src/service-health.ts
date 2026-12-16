import { CLAIM_SERVICES, PROTOCOL_VERSION, TAILSCALE_CONTROL_URL } from "./constants";
import type { ClaimService } from "./schemas/account";

/** `sandboxId`: the sandbox's id; `localSandbox`: on a host workspace, the id of the sandbox on the same computer. */
export type ServiceHello = { service: ClaimService; name: string; version: string; sandboxId?: string; localSandbox?: string };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

/**
 * Recognises a Tesseract controller from its unauthenticated `GET /v1/health` body (sandbox, host shell or host
 * workspace), including controllers that predate the `service`/`name` fields. Null for anything else.
 */
export function describeServiceHealth(body: unknown): ServiceHello | null {
  if (!isRecord(body) || body.ok !== true || body.protocolVersion !== PROTOCOL_VERSION) return null;
  const version = text(body.version);
  if (version === null) return null;
  const declared = CLAIM_SERVICES.find((service) => service === body.service);
  const service: ClaimService | null =
    declared ?? (text(body.hostId) ? "host-shell" : body.runtime === "host" ? "host-workspace" : text(body.sandboxId) ? "sandbox" : null);
  if (service === null) return null;
  const name = text(body.name) ?? text(body.hostId) ?? text(body.sandboxId) ?? service;
  const hello: ServiceHello = { service, name, version };
  const sandboxId = text(body.sandboxId);
  const localSandbox = text(body.localSandbox);
  if (service === "sandbox" && sandboxId) hello.sandboxId = sandboxId;
  if (service === "host-workspace" && localSandbox) hello.localSandbox = localSandbox;
  return hello;
}

/** True when `controlUrl` is Tailscale's hosted control plane: empty (the default) or `TAILSCALE_CONTROL_URL`. */
export function isTailscaleControlUrl(controlUrl: string | null | undefined): boolean {
  const value = controlUrl?.trim().replace(/\/+$/, "") ?? "";
  return value === "" || value === TAILSCALE_CONTROL_URL;
}
