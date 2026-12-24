import type { SpeechSettings } from "../types";

export const SPEECH_STORE_NAME = "tesseract.speech";
export const SPEECH_STORE_VERSION = 1;

export const DEFAULT_SPEECH_SETTINGS: SpeechSettings = { rate: 1, pitch: 1, volume: 1, voiceId: null };

export const SPEECH_RANGES = {
  rate: { min: 0.5, max: 2.5, step: 0.05 },
  pitch: { min: 0.5, max: 2, step: 0.05 },
  volume: { min: 0.1, max: 1, step: 0.05 },
} as const satisfies Record<keyof Omit<SpeechSettings, "voiceId">, { min: number; max: number; step: number }>;
