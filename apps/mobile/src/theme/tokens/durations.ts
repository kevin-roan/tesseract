/** Motion tokens (docs/mobile/rewrite.md). Milliseconds and cubic-bezier control points. */

export const Durations = {
  instant: 0,
  /** Press feedback. */
  fastest: 80,
  /** Fades, tab and state changes. */
  fast: 120,
  /** List changes, screen push. */
  normal: 180,
  /** Sheets. */
  slow: 240,
  slower: 240,
  slowest: 240,
} as const;

export type DurationToken = keyof typeof Durations;

const EaseOut = [0.16, 1, 0.3, 1] as const;

export const Easings = {
  standard: EaseOut,
  decelerate: EaseOut,
  accelerate: [0.3, 0, 1, 1],
  emphasized: EaseOut,
  linear: [0, 0, 1, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

export type EasingToken = keyof typeof Easings;

/** How far a pressed element sinks (`usePressScale`): cards barely, small controls a little more. */
export const PressScale = {
  card: 0.98,
  control: 0.95,
} as const;

/** Assistant-specific timings, shared between chat UI and voice UI. */
export const Timings = {
  /** One cycle of the three-dot "thinking" indicator. */
  typingIndicator: 1200,
  /** Text cursor blink while a response streams. */
  streamCursorBlink: 620,
  /** How long a streamed chunk fades in for. */
  streamChunkFade: 160,
  /** Mic level meter refresh. */
  voiceMeter: 100,
  /** Toast / snackbar visible time before auto-dismiss. */
  toast: 4000,
  /** A banner sliding in or out, with the screen making room for it. */
  bannerSlide: 280,
  /** Debounce before firing a search request. */
  searchDebounce: 300,
  /** Long-press to open a message action menu. */
  longPress: 500,
} as const;

/** Floating window springs. `duration` is the perceived one; a `dampingRatio` under 1 bounces. */
export const WindowSprings = {
  open: { duration: 340, dampingRatio: 0.7 },
  /** Minimizing or closing into the button. */
  close: { duration: 260, dampingRatio: 0.75 },
  /** Into the full app, where an overshoot would show past the screen's edges. */
  expand: { duration: 240, dampingRatio: 1 },
} as const;

/** Loops, for live indicators only. */
export const LoopMotion = {
  spinner: 800,
  pulse: 1600,
  orbit: 7200,
  pulseFloor: 0.35,
} as const;

export const ChartMotion = {
  reveal: Durations.slow,
  pulse: 2880,
  stream: 14400,
  pulseFloor: 0.35,
} as const;

/** Wordmark easter egg: letters cycle through random capitals, then settle left to right. */
export const ScrambleMotion = {
  /** From the first scrambled frame to the last letter settling. */
  duration: 480,
  /** How often the unsettled letters pick a new glyph. */
  frame: 45,
  /** Share of the run spent fully scrambled before the first letter settles. */
  hold: 0.25,
} as const;

/** Launch intro: embers gather into the wordmark, it holds, then the app fades in. */
export const IntroMotion = {
  /** Lets the native splash finish fading. */
  delay: Durations.fast,
  form: 1050,
  settle: 420,
  exit: 240,
} as const;

export const Stagger = { tight: 0, normal: 0, loose: 0 } as const;

export const StaggerCap = 0;
