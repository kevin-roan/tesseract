import { z } from "zod";
import { AGENT_SESSION_ID_PATTERN } from "../constants";

/** Longest text one `POST /v1/tts/speech` speaks; clients send a sentence or a few at a time. */
export const TTS_MAX_TEXT = 4000;
export const TTS_RATE_RANGE = { min: 0.5, max: 2.5 } as const;
export const TTS_ACCENTS = ["US", "British"] as const;
export const TTS_QUALITIES = ["medium", "high"] as const;

export const TtsVoiceSchema = z.object({
  /** Piper's name for the model, such as "en_US-lessac-medium". */
  id: z.string(),
  name: z.string(),
  accent: z.enum(TTS_ACCENTS),
  quality: z.enum(TTS_QUALITIES),
  sizeBytes: z.int().nonnegative(),
  installed: z.boolean(),
  installing: z.boolean(),
  /** 0 to 1 while installing. */
  progress: z.number().min(0).max(1),
  /** Why the last install failed. */
  error: z.string().nullable(),
});
export type TtsVoice = z.infer<typeof TtsVoiceSchema>;

export const TtsStatusSchema = z.object({
  /** False where Piper has no build for the computer. */
  supported: z.boolean(),
  /** English voices, in the order "automatic" prefers them. */
  voices: z.array(TtsVoiceSchema),
});
export type TtsStatus = z.infer<typeof TtsStatusSchema>;

export const SynthesizeSpeechSchema = z.object({
  voice: z.string().min(1).max(128),
  text: z.string().trim().min(1).max(TTS_MAX_TEXT),
  /** 1 is the normal speaking speed. */
  rate: z.number().min(TTS_RATE_RANGE.min).max(TTS_RATE_RANGE.max).optional(),
});
export type SynthesizeSpeech = z.infer<typeof SynthesizeSpeechSchema>;

/** Longest reply that can be turned into a script; the server passes on its beginning when it is very long. */
export const SPEECH_SCRIPT_MAX_TEXT = 500_000;

/** A markdown reply to say in plain speech, and the run or the session it is from, whose provider writes the script. */
export const CreateSpeechScriptSchema = z.object({
  text: z.string().trim().min(1).max(SPEECH_SCRIPT_MAX_TEXT),
  runId: z.string().min(1).max(128).optional(),
  sessionId: z.string().regex(AGENT_SESSION_ID_PATTERN).optional(),
});
export type CreateSpeechScript = z.infer<typeof CreateSpeechScriptSchema>;

export const SpeechScriptSchema = z.object({ text: z.string().min(1) });
export type SpeechScript = z.infer<typeof SpeechScriptSchema>;

/**
 * A saved read-aloud voice is empty (automatic: Piper when a voice is installed, else the device),
 * `DEVICE_VOICE_ID`, `piper:<voice id>`, or the id of one of the device's own voices.
 */
export const PIPER_VOICE_PREFIX = "piper:";
export const DEVICE_VOICE_ID = "device";

export interface ReadAloudVoice {
  /** The Piper voice to read with; null reads with the device. */
  piper: string | null;
  /** The device voice to use, also when Piper fails; null is the device's default. */
  device: string | null;
}

/** `status` is null when the computer couldn't be asked, which falls back to the device. */
export function resolveReadAloudVoice(choice: string | null, status: TtsStatus | null): ReadAloudVoice {
  if (choice === DEVICE_VOICE_ID) return { piper: null, device: null };
  if (choice && !choice.startsWith(PIPER_VOICE_PREFIX)) return { piper: null, device: choice };
  const installed = status?.voices.filter((voice) => voice.installed) ?? [];
  const wanted = choice?.slice(PIPER_VOICE_PREFIX.length);
  const voice = installed.find(({ id }) => id === wanted) ?? installed[0];
  return { piper: voice?.id ?? null, device: null };
}
