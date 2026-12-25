import { PauseIcon, PlayIcon, SpeakerHighIcon, type Icon } from "phosphor-react-native";

import type { SpeechStatus } from "../types";
import type { SpeechLevel } from "./controls";

export const SPEECH_COPY = {
  title: "Read aloud",
  speak: "Read aloud",
  cancel: "Cancel reading",
  pause: "Pause reading",
  resume: "Resume reading",
  stop: "Stop reading",
  back: "Previous sentence",
  forward: "Next sentence",
  progress: "Reading progress",
  preparing: "Getting ready to read…",
  speedHint: "Changes the reading speed",
  controls: "Voice and speed",
  failed: "Couldn't read this reply",
  sampleFailed: "Couldn't play the preview",
  dismiss: "Dismiss",
  voice: "Voice",
  defaultVoice: "Device default",
  defaultVoiceDetail: "Follows the voice set on this device",
  automatic: "Automatic",
  automaticDetail: "A Piper voice when one is downloaded, else the device's",
  piperTitle: "Piper voices",
  piperDetail: (accent: string, quality: string, bytes: number) =>
    `${accent} English · ${quality === "high" ? "high quality, slower" : "medium quality"} · ${Math.round(bytes / 1_000_000)} MB`,
  piperDownloading: (progress: number) => `Downloading ${Math.round(progress * 100)}%`,
  download: "Download",
  deleteVoice: (name: string) => `Delete ${name}`,
  deviceTitle: "Device voices",
  enhanced: "Enhanced",
  allVoices: "Show all languages",
  deviceVoices: "Show my language only",
  noVoices: "This device lists no other voices.",
  done: "Done",
  preview: "Preview",
  stopPreview: "Stop preview",
  liveNote: "Changes apply to the reply being read.",
  sample: "This is how replies sound with these settings. Change the speed, pitch or voice until it is easy to follow.",
  reset: "Reset to defaults",
} as const;

export const SPEECH_LEVEL_LABELS: Record<SpeechLevel, string> = { rate: "Speed", pitch: "Pitch", volume: "Volume" };

export const SPEAK_FACES: Record<SpeechStatus, { icon: Icon; label: string }> = {
  idle: { icon: SpeakerHighIcon, label: SPEECH_COPY.speak },
  loading: { icon: SpeakerHighIcon, label: SPEECH_COPY.cancel },
  speaking: { icon: PauseIcon, label: SPEECH_COPY.pause },
  paused: { icon: PlayIcon, label: SPEECH_COPY.resume },
};
