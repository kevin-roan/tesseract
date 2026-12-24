import type { SpeechSettings } from "../types";
import { DEFAULT_SPEECH_SETTINGS, SPEECH_RANGES } from "./constants";

type SpeechLevel = keyof typeof SPEECH_RANGES;

export function clampLevel(level: SpeechLevel, value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_SPEECH_SETTINGS[level];
  const { min, max, step } = SPEECH_RANGES[level];
  const stepped = Number((Math.round(value / step) * step).toFixed(2));
  return Math.min(max, Math.max(min, stepped));
}

export const sanitizeSpeechSettings = (saved: Partial<SpeechSettings>): SpeechSettings => ({
  rate: clampLevel("rate", saved.rate),
  pitch: clampLevel("pitch", saved.pitch),
  volume: clampLevel("volume", saved.volume),
  voiceId: typeof saved.voiceId === "string" ? saved.voiceId : null,
});
