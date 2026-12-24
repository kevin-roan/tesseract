export const SPEECH_RATE = { min: 0.5, max: 2.5, default: 1 } as const;
export const SPEECH_MAX_TEXT = 4000;

export function clampSpeechRate(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return SPEECH_RATE.default;
  return Math.min(SPEECH_RATE.max, Math.max(SPEECH_RATE.min, value));
}
