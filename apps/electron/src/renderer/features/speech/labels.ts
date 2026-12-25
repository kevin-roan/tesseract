import type { IconName } from "../../theme/icons";
import type { SpeechStatus } from "./types";

export const SPEECH_LABELS = {
  bar: "Read aloud",
  stop: "Stop reading",
  open: "Open the chat being read",
  back: "Previous sentence",
  forward: "Next sentence",
  speed: "Reading speed",
  preparing: "Getting the reply ready to read…",
  position: (index: number, total: number) => `${index + 1} of ${total}`,
  rate: (rate: number) => `${rate}×`,
  empty: "There is nothing to read in this reply.",
  timeout: "The system's speech engine didn't respond.",
  unavailable: "This system has no voices to read with.",
  engineFailed: "The system's speech engine failed.",
  failed: (error: string) => `Couldn't read this aloud: ${error}`,
} as const;

export const SPOKEN = {
  codeBlock: (language: string) => (language ? `Code block, ${language}.` : "Code block."),
  image: "image",
  link: "link",
  done: "Done: ",
  todo: "To do: ",
} as const;

export const SPEAK_FACES: Readonly<Record<SpeechStatus, { icon: IconName; label: string }>> = {
  idle: { icon: "volumeUp", label: "Read aloud" },
  preparing: { icon: "close", label: "Cancel reading" },
  loading: { icon: "pause", label: "Pause reading" },
  speaking: { icon: "pause", label: "Pause reading" },
  paused: { icon: "play", label: "Resume reading" },
};
