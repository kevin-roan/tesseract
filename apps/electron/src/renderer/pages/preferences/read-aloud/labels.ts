export const READ_ALOUD_LABELS = {
  title: "Read aloud",
  description: "The speaker button under a reply reads it with this computer's own voices. No text leaves the computer.",
  speed: "Speed",
  voice: "Voice",
  defaultVoice: "System default",
  preview: "Preview",
  play: "Play",
  stop: "Stop",
  sample: "This is how replies sound with these settings. Change the speed or the voice until it is easy to follow.",
  saveFailed: (error: string) => `Couldn't save the reading settings: ${error}`,
} as const;
