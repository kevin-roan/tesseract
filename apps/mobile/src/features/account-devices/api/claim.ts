import type { FetchLike, HttpResponse } from "@tesseract/client";
import { AccountErrorSchema, ClaimResponseSchema, restPaths, type ClaimResponse } from "@tesseract/protocol";

import { tailnetTransport } from "@/features/tailnet";

import { CLAIM_TIMEOUT_MS } from "../utils/constants";
import { CLAIM_INVALID_RESPONSE_CODE, CLAIM_NETWORK_CODE, CLAIM_TIMEOUT_CODE, ClaimError } from "./errors";

export type ClaimOptions = { fetch?: FetchLike; timeoutMs?: number };

/** `{ assertion }` (account service, ADR 0016) or `{ mode: "tailnet" }` (the caller's tailnet identity, ADR 0017). */
export type ClaimBody = { assertion: string } | { mode: "tailnet" };

export const TAILNET_CLAIM: ClaimBody = { mode: "tailnet" };

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** `POST /v1/auth/claim` on a controller (no bearer): trades an assertion, or the phone's tailnet identity, for a device token. */
export async function claimController(
  baseUrl: string,
  claim: ClaimBody,
  { fetch = tailnetTransport.fetch, timeoutMs = CLAIM_TIMEOUT_MS }: ClaimOptions = {},
): Promise<ClaimResponse> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  let response: HttpResponse;
  try {
    response = await fetch(`${baseUrl.replace(/\/+$/, "")}${restPaths.authClaim()}`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(claim),
      signal: controller.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ClaimError(0, timedOut ? CLAIM_TIMEOUT_CODE : CLAIM_NETWORK_CODE, message);
  } finally {
    clearTimeout(timer);
  }
  const body = parseJson(await response.text().catch(() => ""));
  if (!response.ok) {
    const parsed = AccountErrorSchema.safeParse(body);
    throw parsed.success
      ? new ClaimError(response.status, parsed.data.error.code, parsed.data.error.message)
      : new ClaimError(response.status, `http_${response.status}`, response.statusText);
  }
  const parsed = ClaimResponseSchema.safeParse(body);
  if (!parsed.success) throw new ClaimError(response.status, CLAIM_INVALID_RESPONSE_CODE, parsed.error.message);
  return parsed.data;
}
