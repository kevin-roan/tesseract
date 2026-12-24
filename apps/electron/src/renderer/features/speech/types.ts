import type { SpeechVoice } from "../../../shared/contracts/speech";

export type SpeechStatus = "idle" | "loading" | "speaking" | "paused";

export interface SpeechOptions {
  rate: number;
  /** Empty for the system's default voice. */
  voiceId: string;
}

export interface SpeechEngine {
  voices(): Promise<SpeechVoice[]>;
  /** Resolves once `text` was spoken, or right away when aborted. */
  speak(text: string, options: SpeechOptions, signal: AbortSignal, onStart: () => void): Promise<void>;
}
