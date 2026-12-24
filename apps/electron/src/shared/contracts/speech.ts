import type { DefineContract } from "../ipc-types";

export interface SpeechVoice {
  id: string;
  name: string;
  language: string;
}

export interface SpeechRequest {
  text: string;
  /** 1 is the normal speaking speed. */
  rate: number;
  /** Empty for the voice of the system language. */
  voiceId: string;
}

/** eSpeak NG on Linux, where Chromium has no voices of its own. */
export type SpeechContract = DefineContract<{
  methods: {
    voices(): SpeechVoice[];
    /** A WAV file. */
    synthesize(request: SpeechRequest): Uint8Array;
  };
  events: Record<never, never>;
}>;
