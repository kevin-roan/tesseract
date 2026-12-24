import { ApiError, type TesseractClient } from "@tesseract/client";
import type { ProviderSettings } from "@tesseract/protocol";

const NOT_FOUND = 404;

/** `null` when the controller is too old to have providers. */
export async function fetchProviders(client: TesseractClient, signal?: AbortSignal): Promise<ProviderSettings | null> {
  try {
    return await client.providers({ signal });
  } catch (error) {
    if (error instanceof ApiError && error.status === NOT_FOUND) return null;
    throw error;
  }
}
