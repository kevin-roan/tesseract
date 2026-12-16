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
