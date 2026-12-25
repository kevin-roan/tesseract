export type SpeechStatus = "idle" | "loading" | "speaking" | "paused";

export type SpeechVoice = { id: string; name: string; language: string; enhanced: boolean };

export type SpeechSettings = {
  /** 1 is the normal speaking speed, on both platforms. */
  rate: number;
  pitch: number;
  volume: number;
  /** `null` is the device's default voice. */
  voiceId: string | null;
};

/** Writes what to say for a reply. */
export type SpeechScriptWriter = (signal: AbortSignal) => Promise<string>;

export type SpeechPlayer = {
  /** Reads `markdown`, or what `write` makes of it, from the start, replacing whatever is being read. */
  play: (id: string, markdown: string, write?: SpeechScriptWriter) => Promise<void>;
  /** Play, pause or resume, depending on whether `id` is the message being read. */
  toggle: (id: string, markdown: string, write?: SpeechScriptWriter) => Promise<void>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  /** Moves by whole sentences; negative goes back. */
  skip: (sentences: number) => void;
};
