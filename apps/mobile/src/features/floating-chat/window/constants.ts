export const WINDOW_OPEN_EVENT = "tesseract.floatingChat.open";
export const WINDOW_MAIN_EVENT = "tesseract.floatingChat.main";
export const SHIMMER_DURATION_MS = 1400;

export const APP_LINKS = {
  home: "tesseract://",
  chat: (runId: string) => `tesseract://sandbox/agent/${encodeURIComponent(runId)}`,
} as const;
