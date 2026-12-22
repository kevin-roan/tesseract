export type RecordedClip = {
  uri: string;
  durationMs: number;
  levels: number[];
};

/** Words the recognizer has settled on, and the phrase it may still revise. */
export type DictationTranscript = { settled: string; interim: string };

export type VoicePhase = "idle" | "recording" | "transcribing" | "failed";
