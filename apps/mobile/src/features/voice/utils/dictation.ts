import type { ExpoSpeechRecognitionErrorCode, ExpoSpeechRecognitionResultEvent } from "expo-speech-recognition";

import type { DictationTranscript } from "../types";
import { DICTATION_ERRORS, FALLBACK_LOCALE, VOLUME_RANGE } from "./constants";
import { normalizeMetering } from "./levels";

const joinWords = (...parts: string[]): string =>
  parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ");

/** Partial results replace each other until one is final; a final one is kept and the next phrase starts over. */
export function applyResult(current: DictationTranscript, event: ExpoSpeechRecognitionResultEvent): DictationTranscript {
  const spoken = event.results[0]?.transcript.trim() ?? "";
  if (!spoken) return current;
  return event.isFinal ? { settled: joinWords(current.settled, spoken), interim: "" } : { ...current, interim: spoken };
}

export const transcriptText = ({ settled, interim }: DictationTranscript): string => joinWords(settled, interim);

export function appendDictation(draft: string, spoken: string): string {
  if (!spoken) return draft;
  if (!draft.trim()) return spoken;
  return /\s$/.test(draft) ? `${draft}${spoken}` : `${draft} ${spoken}`;
}

const normalizeLocale = (locale: string): string => locale.replace(/_/g, "-").toLowerCase();

/** The device's locale when the recognizer knows it, else the same language in another region. */
export function pickLocale(wanted: string, supported: readonly string[]): string {
  const target = normalizeLocale(wanted);
  const language = target.split("-")[0];
  return (
    supported.find((locale) => normalizeLocale(locale) === target) ??
    supported.find((locale) => normalizeLocale(locale).split("-")[0] === language) ??
    FALLBACK_LOCALE
  );
}

/** The recognizer reports the peak on its own scale; the waveform expects an average in dB. */
export function volumeToLevel(value: number): number {
  const { min, max, floorDb, peakOffsetDb } = VOLUME_RANGE;
  return normalizeMetering(floorDb * (1 - (value - min) / (max - min)) - peakOffsetDb);
}

export function dictationError(code: ExpoSpeechRecognitionErrorCode, message: string, heard: boolean): string | null {
  if (code === "aborted") return null;
  if (heard && (code === "no-speech" || code === "interrupted")) return null;
  return DICTATION_ERRORS[code] ?? message;
}
