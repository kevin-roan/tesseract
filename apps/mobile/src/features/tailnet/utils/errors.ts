export const TAILNET_UNAVAILABLE_CODE = "tailnet_unavailable";

/** This build has no Tesseract Network library (Expo Go, web, or a native build without the tailnet artifact). */
export class TailnetUnavailableError extends Error {
  readonly code = TAILNET_UNAVAILABLE_CODE;

  constructor(message = "The Tesseract Network is not available in this build") {
    super(message);
    this.name = "TailnetUnavailableError";
  }
}

export function isTailnetUnavailableError(error: unknown): error is TailnetUnavailableError {
  return error instanceof TailnetUnavailableError || (error as { code?: unknown } | null)?.code === TAILNET_UNAVAILABLE_CODE;
}

/** The receiving device runs Taildrop but has no saved login, so it refuses every file (Tailscale's own wording). */
const PEER_NOT_READY = "failed to get taildrop manager";

export const TAILDROP_PEER_NOT_READY = "That device can't receive files right now. Restart Tesseract on it, sign in again if asked, then retry.";

/** Replaces the native library's wording for a Taildrop failure the user can act on; other errors pass through. */
export function taildropSendError(error: unknown): unknown {
  if (!(error instanceof Error) || !error.message.includes(PEER_NOT_READY)) return error;
  return new Error(TAILDROP_PEER_NOT_READY, { cause: error });
}
