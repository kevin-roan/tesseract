/** Zod-free remote desktop constants (see `schemas/desktop.ts`), importable by the browser pages. */

export const DESKTOP_SOURCE_KINDS = ["screen", "window"] as const;
export type DesktopSourceKind = (typeof DESKTOP_SOURCE_KINDS)[number];

export const DESKTOP_CODECS = ["h264", "jpeg"] as const;
export type DesktopCodec = (typeof DESKTOP_CODECS)[number];

/** Binary video flags (same bits as `ANDROID_H264_FLAGS`). */
export const DESKTOP_FRAME_FLAGS = { config: 1, keyFrame: 2 } as const;

/** What a paired phone may do without asking the desktop user each time; set only on the desktop. */
export const DESKTOP_POLICIES = ["off", "ask", "view", "control"] as const;
export type DesktopPolicy = (typeof DESKTOP_POLICIES)[number];

export const DESKTOP_MODIFIERS = ["ctrl", "alt", "shift", "meta"] as const;
export type DesktopModifier = (typeof DESKTOP_MODIFIERS)[number];

export const DESKTOP_BUTTONS = ["left", "right", "middle"] as const;
export type DesktopButton = (typeof DESKTOP_BUTTONS)[number];

const LETTERS = "abcdefghijklmnopqrstuvwxyz".split("");
const DIGITS = "0123456789".split("");
const FUNCTION_KEYS = Array.from({ length: 12 }, (_, i) => `f${i + 1}`);
/** Named keys a viewer may press (shortcuts use letters/digits with modifiers; free text goes through `text`). */
export const DESKTOP_KEYS = [
  ...LETTERS,
  ...DIGITS,
  ...FUNCTION_KEYS,
  "enter",
  "escape",
  "tab",
  "backspace",
  "delete",
  "space",
  "up",
  "down",
  "left",
  "right",
  "home",
  "end",
  "pageup",
  "pagedown",
  "insert",
  "minus",
  "equal",
  "bracketleft",
  "bracketright",
  "backslash",
  "semicolon",
  "quote",
  "comma",
  "period",
  "slash",
  "backquote",
  "ctrl",
  "alt",
  "shift",
  "meta",
] as const;
export type DesktopKey = (typeof DESKTOP_KEYS)[number];

/** States the viewer page reports to the app (`desktop-state`) and the daemon sends the viewer (`state`). */
export const DESKTOP_VIEW_STATES = [
  "connecting",
  "waiting", // waiting for the desktop user to allow viewing
  "streaming",
  "denied", // the desktop user declined, or policy is `off`
  "source-gone", // the window closed / the screen was unplugged / sharing stopped on the desktop
  "offline", // the desktop app is not connected to the daemon
  "reconnecting",
  "ended", // the desktop user stopped the session, or it expired
  "error",
] as const;
export type DesktopViewState = (typeof DESKTOP_VIEW_STATES)[number];

export const DESKTOP_LIMITS = {
  maxSources: 64,
  maxSourceNameLength: 200,
  maxTextLength: 300,
  maxScroll: 20,
  /** Input messages per viewer per second; the excess is dropped (and counted in the audit log). */
  maxInputPerSecond: 240,
  maxStreams: 8,
  maxViewers: 4,
  minMaxSize: 320,
  maxMaxSize: 3840,
  defaultMaxSize: 1600,
  minFps: 1,
  maxFps: 60,
  defaultFps: 30,
  defaultBitRate: 4_000_000,
  minBitRate: 250_000,
  maxBitRate: 20_000_000,
  /** How long a viewer waits for the desktop user's answer before the request is dropped. */
  approvalTimeoutMs: 60_000,
  /** A granted viewing session lasts at most this long without a new approval (policy `ask`). */
  sessionTtlMs: 8 * 60 * 60_000,
  thumbnailMaxWidth: 480,
  maxThumbnailBytes: 512 * 1024,
  /** A viewer socket buffering more than this skips frames until the next key frame. */
  backpressureBytes: 512 * 1024,
  maxFrameBytes: 8 * 1024 * 1024,
} as const;
