import type { TesseractClient } from "@tesseract/client";
import type { TtsStatus, TtsVoice } from "@tesseract/protocol";
import { useCallback, useEffect, useState } from "react";

import { forgetPiperStatus } from "../services/piper-status";
import { PIPER_POLL_MS } from "../utils/engine-constants";

/** The computer's Piper voices while `enabled`, followed closely while one downloads. */
export function usePiperVoices(enabled: boolean, client: TesseractClient | null) {
  const [status, setStatus] = useState<TtsStatus | null>(null);

  const load = useCallback((request: () => Promise<TtsStatus>) => {
    forgetPiperStatus();
    // An older controller has no Piper voices, so the section is left out.
    Promise.resolve().then(request).then(setStatus, () => undefined);
  }, []);

  useEffect(() => {
    if (enabled && client) load(() => client.tts());
  }, [enabled, client, load]);

  const installing = status?.voices.some((voice) => voice.installing) === true;
  useEffect(() => {
    if (!enabled || !client || !installing) return;
    const timer = setInterval(() => load(() => client.tts()), PIPER_POLL_MS);
    return () => clearInterval(timer);
  }, [enabled, client, installing, load]);

  const voices: TtsVoice[] = client && status?.supported ? status.voices : [];
  return {
    voices,
    download: useCallback(
      (id: string) => {
        if (client) load(() => client.installTtsVoice(id));
      },
      [client, load],
    ),
    remove: useCallback(
      (id: string) => {
        if (client) load(() => client.deleteTtsVoice(id));
      },
      [client, load],
    ),
  };
}
