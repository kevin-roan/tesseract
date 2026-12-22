import { RecordingPresets, type RecordingOptions } from "expo-audio";
import type { ExpoSpeechRecognitionErrorCode } from "expo-speech-recognition";

import type { DictationTranscript } from "../types";

export const MIN_RECORDING_MS = 500;
export const MAX_RECORDING_MS = 5 * 60_000;
export const RECORDER_POLL_MS = 80;
/** RMS of a loud voice; anything above reads as a full bar. */
export const FULL_SCALE_RMS = 0.3;
export const MIN_LEVEL = 0.06;
export const LIVE_LEVEL_COUNT = 32;
export const BUBBLE_LEVEL_COUNT = 32;
export const VOICE_MIME_TYPES: Record<string, string> = { m4a: "audio/mp4", mp4: "audio/mp4", webm: "audio/webm", "3gp": "audio/3gpp", caf: "audio/x-caf", wav: "audio/wav" };
export const DEFAULT_VOICE_MIME_TYPE = "audio/mp4";
export const VOICE_FILE_PREFIX = "voice-message";
export const RECORDING_OPTIONS: RecordingOptions = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true };
/** Matches the desktop app's live waveform. */
export const LIVE_WAVE = {
  minBar: 4,
  maxBarWidth: 4,
  duration: 140,
  easing: [0.22, 1, 0.36, 1],
  oldestOpacity: 0.35,
  opacityCurve: 1.4,
  /** Share of the width over which the oldest sound fades out at the left edge. */
  edgeFade: 0.22,
} as const;
export const RECORDING_PULSE = { duration: 1200, floor: 0.35 } as const;
export const PLAYER_UPDATE_MS = 100;
export const GEMINI_FALLBACK_PREFIX = "Gemini unavailable — used native transcription";

export const EMPTY_TRANSCRIPT: DictationTranscript = { settled: "", interim: "" };
export const FALLBACK_LOCALE = "en-US";
export const DICTATION_TICK_MS = 250;
/** How long the last words may take to arrive after stopping. */
export const DICTATION_SETTLE_MS = 3000;
/** The recognizer's volume scale and the dB range it stands for. */
export const VOLUME_RANGE = { min: -2, max: 10, floorDb: -60, peakOffsetDb: 10 } as const;
export const DICTATION_COPY = {
  listening: "Listening…",
  denied: "Allow microphone and speech recognition access in Settings to dictate.",
  unavailable: "Dictation isn't available in this version of the app.",
} as const;
export const DICTATION_ERRORS: Partial<Record<ExpoSpeechRecognitionErrorCode, string>> = {
  "no-speech": "No speech was recognised.",
  "not-allowed": DICTATION_COPY.denied,
  "service-not-allowed": "Turn on Dictation in Settings → General → Keyboard, then try again.",
  "language-not-supported": "Apple dictation doesn't support this device's language.",
  "audio-capture": "The microphone isn't available right now. Try again.",
  interrupted: "Dictation was interrupted.",
  network: "Dictation lost its connection. Try again.",
};
