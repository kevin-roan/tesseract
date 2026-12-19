import {
  AbortError,
  ApiError,
  NetworkError,
  ProtocolError,
  ProtocolVersionError,
  TimeoutError,
  isAuthError,
} from "@tesseract/client";

import type { SandboxIssue } from "../types";

export function describeError(error: unknown): string {
  if (isAuthError(error)) return "This computer rejected the token. Pair it again with a fresh link.";
  if (error instanceof ApiError) return error.message;
  if (error instanceof TimeoutError) return "The computer took too long to answer.";
  if (error instanceof NetworkError) return "Can't reach the computer. Check that Tailscale is connected on this device.";
  if (error instanceof ProtocolVersionError) {
    return `The computer speaks protocol v${String(error.serverVersion)} and this app speaks v${error.clientVersion}. Update the app or Tesseract on the computer so they match.`;
  }
  if (error instanceof ProtocolError) {
    return "The controller answered in an unexpected format. Update the app or Tesseract on the computer so their versions match.";
  }
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong.";
}

export function isRetryableError(error: unknown): boolean {
  if (error instanceof AbortError || error instanceof ProtocolError) return false;
  if (error instanceof ApiError) return error.status >= 500 || error.status === 408 || error.status === 429;
  return true;
}

/** Lost reach to the computer: the connection island reports it, so screens don't add a card of their own. */
export function isConnectionError(error: unknown): boolean {
  return error instanceof NetworkError || error instanceof TimeoutError;
}

/** Problems that retrying cannot fix: the token was revoked or the controller speaks another protocol version. */
export function issueForError(error: unknown): SandboxIssue | null {
  if (isAuthError(error)) return "unauthorized";
  if (error instanceof ProtocolVersionError) return "incompatible";
  return null;
}
