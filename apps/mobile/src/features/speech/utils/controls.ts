import type { SpeechSettings } from "../types";
import { DEFAULT_SPEECH_SETTINGS, SPEECH_RANGES } from "./constants";

export type SpeechLevel = keyof typeof SPEECH_RANGES;

export const SPEECH_LEVELS = ["rate", "pitch", "volume"] as const satisfies readonly SpeechLevel[];
export const SPEED_PRESETS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export const SAMPLE_SPEECH_ID = "speech-sample";

/** The next faster preset, starting over after the fastest. */
export const nextSpeed = (rate: number): number => SPEED_PRESETS.find((preset) => preset > rate) ?? SPEED_PRESETS[0];

const formatTimes = (value: number) => `${Number(value.toFixed(2))}×`;

export const LEVEL_FORMATS: Record<SpeechLevel, (value: number) => string> = {
  rate: formatTimes,
  pitch: formatTimes,
  volume: (value) => `${Math.round(value * 100)}%`,
};

export const isDefaultSettings = ({ rate, pitch, volume, voiceId }: SpeechSettings): boolean =>
  rate === DEFAULT_SPEECH_SETTINGS.rate &&
  pitch === DEFAULT_SPEECH_SETTINGS.pitch &&
  volume === DEFAULT_SPEECH_SETTINGS.volume &&
  voiceId === DEFAULT_SPEECH_SETTINGS.voiceId;
