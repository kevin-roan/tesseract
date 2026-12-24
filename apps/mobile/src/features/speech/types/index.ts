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

export type SpeechPlayer = {
  /** Reads `markdown` from the start, replacing whatever is being read. */
  play: (id: string, markdown: string) => Promise<void>;
  /** Play, pause or resume, depending on whether `id` is the message being read. */
  toggle: (id: string, markdown: string) => Promise<void>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  /** Moves by whole sentences; negative goes back. */
  skip: (sentences: number) => void;
};
