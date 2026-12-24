import { isApiError, type TesseractClient } from "@tesseract/client";
import type { ProviderSettings } from "@tesseract/protocol";

/** `null` when the controller is too old to have providers. */
export async function fetchProviderSettings(client: TesseractClient, signal?: AbortSignal): Promise<ProviderSettings | null> {
  try {
    return await client.providers({ signal });
  } catch (error) {
    if (isApiError(error) && error.status === 404) return null;
    throw error;
  }
}
