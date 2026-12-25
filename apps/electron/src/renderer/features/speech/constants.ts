export const SPEECH_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export const SPEECH_SAMPLE_ID = "speech-sample";
export const SPEECH_QUERY_KEY = ["speech", "voices"] as const;
/** Pieces longer than this are split, so skipping and changing the speed stay quick. */
export const MAX_SPOKEN_LENGTH = 400;
export const SPEECH_START_TIMEOUT_MS = 8000;
export const VOICES_TIMEOUT_MS = 2000;
export const PIPER_STATUS_TTL_MS = 15_000;
export const PIPER_STATUS_TIMEOUT_MS = 3000;
export const PIPER_SYNTHESIS_TIMEOUT_MS = 20_000;
/** Longer than the computer gives its model, which reports the better error. */
export const SPEECH_SCRIPT_TIMEOUT_MS = 35_000;
export const PIPER_CACHED_CLIPS = 4;
/** A follow-up or an expanded floating chat replaces the view, so the same chat may show again shortly. */
export const LEAVE_GRACE_MS = 500;
