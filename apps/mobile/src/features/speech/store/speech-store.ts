import { create } from "zustand";

import type { SpeechStatus } from "../types";

export type SpeechState = {
  /** The message being read, or the one that failed to be. */
  activeId: string | null;
  status: SpeechStatus;
  /** 0 to 1, by position in the text. */
  progress: number;
  /** The sentence being read. */
  sentence: string;
  error: string | null;
};

export const IDLE_SPEECH: SpeechState = { activeId: null, status: "idle", progress: 0, sentence: "", error: null };

/** Written only by the speech player. */
export const useSpeechStore = create<SpeechState>(() => IDLE_SPEECH);
