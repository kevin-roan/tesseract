export const VOICE_LABELS = {
  mic: "Voice input",
  micShortcut: (keys: string) => (keys ? `Hold Space or ${keys}` : "Hold Space"),
  noSpeech: "No speech was recognised in this recording.",
  noMicrophone: "No microphone was found.",
  denied: "Allow microphone access for Tesseract to use voice input.",
  offline: "Connect to a Tesseract to transcribe voice input.",
  fallback: (reason: string) => `Gemini unavailable, used local transcription: ${reason}`,
} as const;
