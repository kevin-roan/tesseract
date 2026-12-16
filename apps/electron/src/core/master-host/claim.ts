import type { FetchLike } from "@tesseract/client";
import { ClaimResponseSchema, HOST_SHELL_PORT, restPaths } from "@tesseract/protocol";
import { MASTER_HOST_CLAIM_TIMEOUT_MS } from "./constants";
import { isLoopbackUrl, type SavedMasterHost } from "./model";

/**
 * The host shell of the computer serving `apiUrl`: same tailnet host, host shell port (ADR 0017 claim ports).
 * `null` for loopback or unparsable URLs (a local sandbox uses this computer's own host shell).
 */
export function hostShellUrlOf(apiUrl: string): string | null {
  if (isLoopbackUrl(apiUrl)) return null;
  try {
    const url = new URL(apiUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return `http://${url.hostname}:${HOST_SHELL_PORT}`;
  } catch {
    return null;
  }
}

/**
 * Pairs with the host shell next to a remote machine by this computer's tailnet identity (`POST /v1/auth/claim`
 * `{ mode: "tailnet" }`), like the phone does for same-owner computers. `null` when there is no host shell there
 * or it refused the claim.
 */
export async function claimMasterHost(apiUrl: string, fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike): Promise<SavedMasterHost | null> {
  const url = hostShellUrlOf(apiUrl);
  if (!url) return null;
  const response = await fetchImpl(`${url}${restPaths.authClaim()}`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "tailnet" }),
    signal: AbortSignal.timeout(MASTER_HOST_CLAIM_TIMEOUT_MS),
  });
  if (!response.ok) return null;
  let body: unknown;
  try {
    body = JSON.parse(await response.text());
  } catch {
    return null;
  }
  const parsed = ClaimResponseSchema.safeParse(body);
  if (!parsed.success) return null;
  return { url, name: parsed.data.name.trim() || null, token: parsed.data.token };
}
