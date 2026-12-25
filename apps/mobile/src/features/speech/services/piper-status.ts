import type { TesseractClient } from "@tesseract/client";
import type { TtsStatus } from "@tesseract/protocol";

import { PIPER_STATUS_TIMEOUT_MS, PIPER_STATUS_TTL_MS } from "../utils/engine-constants";

let cached: { client: TesseractClient; at: number; value: Promise<TtsStatus | null> } | null = null;

/** Which Piper voices the computer has; null when it can't say, such as with an older controller. */
export function piperStatus(client: TesseractClient): Promise<TtsStatus | null> {
  if (cached?.client !== client || Date.now() - cached.at > PIPER_STATUS_TTL_MS) {
    const value = client.tts({ timeoutMs: PIPER_STATUS_TIMEOUT_MS }).catch(() => null);
    cached = { client, at: Date.now(), value };
  }
  return cached.value;
}

export function forgetPiperStatus(): void {
  cached = null;
}
