import type { TesseractClient } from "@tesseract/client";
import { resolveReadAloudVoice, type TtsStatus } from "@tesseract/protocol";
import { PIPER_STATUS_TTL_MS, PIPER_STATUS_TIMEOUT_MS, PIPER_SYNTHESIS_TIMEOUT_MS, PIPER_CACHED_CLIPS } from "../constants";
import type { SpeechEngine, SpeechOptions } from "../types";
import { playWav } from "./play";

/**
 * Reads with a Piper voice from the connected computer, and with this computer's own voices when
 * Piper isn't chosen, isn't downloaded or fails.
 */
export function createReadAloudEngine(device: SpeechEngine, connected: () => TesseractClient | null): SpeechEngine {
  let status: { client: TesseractClient; at: number; value: Promise<TtsStatus | null> } | null = null;
  const clips = new Map<string, Promise<ArrayBuffer>>();

  function piperStatus(client: TesseractClient): Promise<TtsStatus | null> {
    if (status?.client !== client || Date.now() - status.at > PIPER_STATUS_TTL_MS) {
      const value = client.tts({ timeoutMs: PIPER_STATUS_TIMEOUT_MS }).catch(() => null);
      status = { client, at: Date.now(), value };
    }
    return status.value;
  }

  async function resolve({ voiceId }: SpeechOptions) {
    const client = connected();
    const voice = resolveReadAloudVoice(voiceId, client ? await piperStatus(client) : null);
    return { client, ...voice };
  }

  function clip(client: TesseractClient, voice: string, text: string, rate: number): Promise<ArrayBuffer> {
    const key = `${client.baseUrl}|${voice}|${rate}|${text}`;
    let found = clips.get(key);
    if (!found) {
      found = client.synthesizeSpeech({ voice, text, rate }, { timeoutMs: PIPER_SYNTHESIS_TIMEOUT_MS });
      clips.set(key, found);
      found.catch(() => clips.delete(key));
      if (clips.size > PIPER_CACHED_CLIPS) clips.delete(clips.keys().next().value!);
    }
    return found;
  }

  return {
    voices: () => device.voices(),
    refresh: () => {
      status = null;
    },
    prefetch: (text, options) => {
      void resolve(options).then(({ client, piper }) => {
        if (client && piper) void clip(client, piper, text, options.rate).catch(() => undefined);
      });
    },
    speak: async (text, options, signal, onStart) => {
      const { client, piper, device: deviceVoice } = await resolve(options);
      if (signal.aborted) return;
      if (client && piper) {
        try {
          await playWav(await clip(client, piper, text, options.rate), signal, onStart);
          return;
        } catch {
          status = null;
          if (signal.aborted) return;
        }
      }
      await device.speak(text, { rate: options.rate, voiceId: deviceVoice ?? "" }, signal, onStart);
    },
  };
}
