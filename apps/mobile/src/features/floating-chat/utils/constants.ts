export const QUICK_RUNS = { storageKey: "tesseract.quick-runs", limit: 50 } as const;

export const WINDOW_SIZE = { width: 360, height: 480, minWidth: 288, minHeight: 280 } as const;
/** Room between the window and the screen's edges. */
export const WINDOW_MARGIN = 8;
/** The corner that resizes the window, in the app and natively over other apps; nothing else may sit in it. */
export const WINDOW_RESIZE_HANDLE = 28;
/** Finger travel before a press on the header turns into a drag. */
export const WINDOW_DRAG_SLOP = 6;
/** Size of the window as it leaves the chat button. */
export const WINDOW_ENTER_SCALE = 0.2;
/** Share of the way out of the bubble by which the window is solid. */
export const WINDOW_FADE_SPAN = 0.3;

/** Progress by which the window's contents are gone on the way to the chat button. */
export const WINDOW_CONTENT_FADE_END = 0.6;

export const SHAKE = {
  intervalMs: 60,
  /** Acceleration beyond gravity, in g, that counts as one swing. Walking stays under 1. */
  threshold: 1.3,
  swings: 3,
  windowMs: 900,
  /** Samples closer than this belong to the same swing. */
  gapMs: 100,
  cooldownMs: 1200,
} as const;

export const CARD_AGE_REFRESH_MS = 30_000;

export const FLOATING_CHAT_COPY = {
  brand: "Tesseract",
  expand: "Open in Tesseract",
  minimize: "Minimize",
  close: "Close",
  back: "Back",
  resize: "Resize",
  placeholder: "Ask anything. / commands",
  runs: "Sent from here",
  running: "Running now",
  settle: "Settle",
  settleRun: (title: string) => `Settle ${title}`,
  needsYou: "Needs you",
  noProject: "Workspace",
  hidden: "Hidden",
  incognitoOn: "Incognito: project names hidden (tap to show)",
  incognitoOff: "Incognito: hide project names and titles",
  attachShared: (count: number) => (count === 1 ? "1 shared item is waiting" : `${count} shared items are waiting`),
  attachSharedAction: "Attach",
  openOutput: "Opens its output",
} as const;
