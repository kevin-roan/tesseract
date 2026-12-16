import { NetworkError, TimeoutError } from "@tesseract/client";

import { AccountApiError, describeAccountError } from "@/features/account/api/errors";
import { describeError } from "@/features/sandbox/utils/errors";
import { isTailnetUnavailableError } from "@/features/tailnet/utils/errors";

import { CLAIM_ERRORS } from "../utils/content";

export const CLAIM_NETWORK_CODE = "network_error";
export const CLAIM_TIMEOUT_CODE = "timeout";
export const CLAIM_INVALID_RESPONSE_CODE = "invalid_response";
export const CLAIM_NO_ADDRESS_CODE = "no_address";
export const CLAIM_NOT_RUNNING_CODE = "tailnet_not_running";

/** A failed `POST /v1/auth/claim`, or a claim that could not be sent. */
export class ClaimError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ClaimError";
  }
}

const MESSAGES: Record<string, string> = {
  claim_disabled: CLAIM_ERRORS.claimDisabled,
  http_404: CLAIM_ERRORS.unsupported,
  wrong_account: CLAIM_ERRORS.wrongAccount,
  wrong_audience: CLAIM_ERRORS.invalid,
  invalid_assertion: CLAIM_ERRORS.invalid,
  assertion_replayed: CLAIM_ERRORS.invalid,
  rate_limited: CLAIM_ERRORS.rateLimited,
  [CLAIM_NETWORK_CODE]: CLAIM_ERRORS.unreachable,
  [CLAIM_TIMEOUT_CODE]: CLAIM_ERRORS.timeout,
  [CLAIM_INVALID_RESPONSE_CODE]: CLAIM_ERRORS.invalidResponse,
  [CLAIM_NO_ADDRESS_CODE]: CLAIM_ERRORS.noAddress,
  [CLAIM_NOT_RUNNING_CODE]: CLAIM_ERRORS.notRunning,
};

export function describeClaimError(error: unknown): string {
  if (error instanceof ClaimError) return MESSAGES[error.code] ?? (error.message || CLAIM_ERRORS.invalid);
  if (error instanceof AccountApiError || isTailnetUnavailableError(error)) return describeAccountError(error);
  if (error instanceof TimeoutError) return CLAIM_ERRORS.timeout;
  if (error instanceof NetworkError) return CLAIM_ERRORS.unreachable;
  return describeError(error);
}
