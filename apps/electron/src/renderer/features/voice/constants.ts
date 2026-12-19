import type { SttProvider } from "@tesseract/protocol";

export const VOICE = {
  minRecordingMs: 500,
  maxRecordingMs: 5 * 60_000,
  pollMs: 80,
  /** A shorter Alt+Space press latches recording on; a longer one is push-to-talk. */
  holdMs: 350,
  /** How long Space is held in an empty composer before voice mode opens. */
  spaceHoldMs: 400,
  minLevel: 0.06,
  levelCount: 40,
  /** RMS of a loud voice; anything above reads as a full column. */
  fullScaleRms: 0.3,
  filePrefix: "voice-message",
  provider: "gemini" satisfies SttProvider as SttProvider,
  uploadTimeoutMs: 60_000,
  transcribeTimeoutMs: 6 * 60_000,
  /** Recorder formats, best first: Gemini reads mp4 and ogg; whisper.cpp reads them all through ffmpeg. */
  mimeTypes: ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/webm"],
  extensions: { "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/webm": "webm" } as Record<string, string>,
} as const;

export const VOICE_HOTKEY = { code: "Space", label: "Alt+Space" } as const;
