import type { CreateSpeechScript } from "@tesseract/protocol";
import type { SpeechVoice } from "../../../shared/contracts/speech";

export type SpeechStatus = "idle" | "preparing" | "loading" | "speaking" | "paused";

/** Writes what to say for a reply; null when that can't be done. */
export type SpeechScriptWriter = (signal: AbortSignal) => Promise<string | null>;

/** Where a reply is from: its run, or the session of a chat outside Tesseract. */
export type SpeechSource = Pick<CreateSpeechScript, "runId" | "sessionId">;

/** A chat's reply, which goes on being read in the background after leaving the chat. */
export interface SpokenReply {
  source: SpeechSource;
  write: SpeechScriptWriter;
}

export interface SpeechOptions {
  rate: number;
  /** Empty for the system's default voice. */
  voiceId: string;
}

export interface SpeechEngine {
  voices(): Promise<SpeechVoice[]>;
  /** Gets the next sentence ready, so there is no gap before it. */
  prefetch?(text: string, options: SpeechOptions): void;
  /** Asks again which voices are downloaded. */
  refresh?(): void;
  /** Resolves once `text` was spoken, or right away when aborted. */
  speak(text: string, options: SpeechOptions, signal: AbortSignal, onStart: () => void): Promise<void>;
}
