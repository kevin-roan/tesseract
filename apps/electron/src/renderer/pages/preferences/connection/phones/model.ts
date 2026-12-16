import { ControllerDeviceListSchema, restPaths, type ControllerDevice } from "@tesseract/protocol";
import type { FetchLike } from "@tesseract/client";
import { PHONES_REQUEST_TIMEOUT_MS, PHONES_UNSUPPORTED_STATUSES } from "./constants";
import { PHONES_LABELS as L } from "./labels";

export interface ControllerTarget {
  apiUrl: string;
  token: string;
}

/** Thrown when the controller has no device list (older controller) or the token isn't the main one: the group hides. */
export class PhonesUnsupportedError extends Error {}

function url(target: ControllerTarget, path: string): string {
  return `${target.apiUrl.replace(/\/+$/, "")}${path}`;
}

function headers(target: ControllerTarget): Record<string, string> {
  return { Accept: "application/json", Authorization: `Bearer ${target.token}` };
}

/** `GET /v1/auth/devices` with the main token (ADR 0016 §2e). */
export async function listPhones(fetch: FetchLike, target: ControllerTarget, signal: AbortSignal): Promise<ControllerDevice[]> {
  const response = await fetch(url(target, restPaths.authDevices()), { method: "GET", headers: headers(target), signal });
  if (PHONES_UNSUPPORTED_STATUSES.includes(response.status)) throw new PhonesUnsupportedError(L.http(response.status));
  if (!response.ok) throw new Error(L.http(response.status));
  return ControllerDeviceListSchema.parse(JSON.parse(await response.text())).devices;
}

/** `DELETE /v1/auth/devices/:id`: revokes that phone's device token. */
export async function forgetPhone(fetch: FetchLike, target: ControllerTarget, id: string): Promise<void> {
  const response = await fetch(url(target, restPaths.authDevice(id)), { method: "DELETE", headers: headers(target), signal: AbortSignal.timeout(PHONES_REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error(L.http(response.status));
}

export function phoneSubtitle(device: ControllerDevice, formatWhen: (iso: string) => string | null): string {
  const used = device.lastUsedAt ? L.lastUsed(formatWhen(device.lastUsedAt) ?? device.lastUsedAt) : L.neverUsed;
  return [L.services[device.service], used].join(L.separator);
}
