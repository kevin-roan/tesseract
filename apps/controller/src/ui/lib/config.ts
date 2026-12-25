import { PAGE_MESSAGES, type DesktopPointerMode, type InputMode, type PageState } from "@tesseract/protocol/bridge";
import { LIMITS } from "@tesseract/protocol/constants";
import type { DesktopViewState } from "@tesseract/protocol/desktop";
import type { ITheme } from "@xterm/xterm";
import type { DesktopGestureOptions } from "./desktop-gestures";
import type { MouseButton, TrackpadOptions } from "./gestures";
import type { TouchScrollOptions } from "./touch-scroll";

export type KeyDefinition<K extends string = KeyId> = {
  id: K;
  label: string;
  title: string;
  sticky?: boolean;
};

export type KeyId = "esc" | "tab" | "ctrl" | "ctrl-c" | "left" | "up" | "down" | "right" | "pipe" | "tilde" | "slash";

export type VncHostKeyId = "keyboard" | "browser" | "paste";

export type DeviceBarKeyId = "back" | "home" | "app_switch" | "power" | "keyboard" | "rotate";
export type AndroidBarKeyId = DeviceBarKeyId;

/** `data-device` on the screen page's `<body>`: which device API the shared page drives. */
export type DeviceKind = "android" | "ios";

export const API_PATHS = {
  health: "/v1/health",
  terminal: (id: string) => `/v1/terminals/${encodeURIComponent(id)}`,
  terminalStream: (id: string) => `/v1/terminals/${encodeURIComponent(id)}/stream`,
  vnc: "/v1/display/vnc",
  androidScreen: "/v1/android/screen",
  iosScreen: "/v1/ios/screen",
  desktopView: "/v1/desktop/view",
} as const;

export const FRAGMENT_KEYS = {
  ticket: "ticket",
  session: "session",
  password: "password",
  viewOnly: "viewOnly",
  input: "input",
  maxSize: "maxSize",
  serial: "serial",
  udid: "udid",
  source: "source",
  codec: "codec",
  maxFps: "maxFps",
  view: "view",
} as const;

export const ANDROID_QUERY = { maxSize: "maxSize", serial: "serial", codec: "codec" } as const;

export const DESKTOP_QUERY = { source: "source", codec: "codec", maxSize: "maxSize", maxFps: "maxFps", control: "control" } as const;

export const DEFAULT_INPUT_MODE: InputMode = "trackpad";

export const TICKET_QUERY_PARAM = "ticket";
export const VNC_SUBPROTOCOLS = ["binary"];

export const HOST_MESSAGES = PAGE_MESSAGES;

export const TERMINAL_THEME: ITheme = {
  background: "#0b0e14",
  foreground: "#d6deeb",
  cursor: "#82aaff",
  cursorAccent: "#0b0e14",
  selectionBackground: "#2b3a5a",
  black: "#1d2433",
  red: "#ef5350",
  green: "#9ccc65",
  yellow: "#ffcb6b",
  blue: "#82aaff",
  magenta: "#c792ea",
  cyan: "#7fdbca",
  white: "#d6deeb",
  brightBlack: "#5f6b85",
  brightRed: "#ff6e6e",
  brightGreen: "#c3e88d",
  brightYellow: "#ffe08a",
  brightBlue: "#a6c8ff",
  brightMagenta: "#e0b0ff",
  brightCyan: "#a3f7ea",
  brightWhite: "#ffffff",
  scrollbarSliderBackground: "#8a96ad99",
  scrollbarSliderHoverBackground: "#8a96adcc",
  scrollbarSliderActiveBackground: "#82aaff",
};

export const TERMINAL_OPTIONS = {
  fontSize: 13,
  lineHeight: 1.15,
  fontFamily: '"JetBrains Mono", "Fira Code", "SFMono-Regular", Menlo, Consolas, "DejaVu Sans Mono", monospace',
  scrollback: 5_000,
  cursorBlink: true,
  macOptionIsMeta: true,
  allowProposedApi: false,
} as const;

export const TOUCH_SCROLL_OPTIONS: TouchScrollOptions = {
  slop: 8,
  restMs: 80,
  decayMs: 325,
  minVelocity: 0.05,
  maxVelocity: 6,
};

export const VNC_OPTIONS = {
  qualityLevel: 6,
  compressionLevel: 2,
  background: "#0b0e14",
} as const;

export const KEY_BAR: readonly KeyDefinition[] = [
  { id: "esc", label: "Esc", title: "Escape" },
  { id: "tab", label: "Tab", title: "Tab" },
  { id: "ctrl", label: "Ctrl", title: "Hold Ctrl for the next key", sticky: true },
  { id: "ctrl-c", label: "^C", title: "Ctrl+C" },
  { id: "left", label: "←", title: "Left" },
  { id: "up", label: "↑", title: "Up" },
  { id: "down", label: "↓", title: "Down" },
  { id: "right", label: "→", title: "Right" },
  { id: "pipe", label: "|", title: "Pipe" },
  { id: "tilde", label: "~", title: "Tilde" },
  { id: "slash", label: "/", title: "Slash" },
];

export const VNC_HOST_KEYS: readonly KeyDefinition<VncHostKeyId>[] = [
  { id: "keyboard", label: "⌨", title: "Keyboard" },
  { id: "browser", label: "URL", title: "Browser URL" },
  { id: "paste", label: "Paste", title: "Paste the phone clipboard" },
];

export const ANDROID_BAR: readonly KeyDefinition<AndroidBarKeyId>[] = [
  { id: "back", label: "◁", title: "Back" },
  { id: "home", label: "○", title: "Home" },
  { id: "app_switch", label: "▢", title: "Recent apps" },
  { id: "keyboard", label: "⌨", title: "Keyboard" },
  { id: "rotate", label: "⟳", title: "Rotate" },
];

export const IOS_BAR: readonly KeyDefinition<DeviceBarKeyId>[] = [
  { id: "home", label: "○", title: "Home" },
  { id: "power", label: "⏻", title: "Lock" },
  { id: "keyboard", label: "⌨", title: "Keyboard" },
];

/** Hardware keys of the phone keyboard forwarded as Android keys. */
export const ANDROID_HARDWARE_KEYS: Record<string, "enter" | "tab" | "escape" | "up" | "down" | "left" | "right"> = {
  Enter: "enter",
  Tab: "tab",
  Escape: "escape",
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

export const ANDROID_INPUT = {
  maxPointers: LIMITS.maxAndroidPointerId + 1,
  maxTextBytes: LIMITS.maxAndroidTextLength,
  maxScroll: LIMITS.maxAndroidScroll,
  wheelPixelsPerStep: 100,
  wheelLinesPerStep: 3,
} as const;

export type DeviceProfile = {
  screenPath: string;
  title: string;
  bar: readonly KeyDefinition<DeviceBarKeyId>[];
  stateMessage: string;
  needTicketMessage: string;
  /** Fragment key and query parameter naming the device. */
  deviceParam: string;
  /** Whether the daemon can send H.264 (else always JPEG). */
  h264: boolean;
};

export const DEVICE_PROFILES: Record<DeviceKind, DeviceProfile> = {
  android: {
    screenPath: API_PATHS.androidScreen,
    title: "Android emulator",
    bar: ANDROID_BAR,
    stateMessage: PAGE_MESSAGES.androidState,
    needTicketMessage: PAGE_MESSAGES.androidNeedTicket,
    deviceParam: FRAGMENT_KEYS.serial,
    h264: true,
  },
  ios: {
    screenPath: API_PATHS.iosScreen,
    title: "iOS Simulator",
    bar: IOS_BAR,
    stateMessage: PAGE_MESSAGES.iosState,
    needTicketMessage: PAGE_MESSAGES.iosNeedTicket,
    deviceParam: FRAGMENT_KEYS.udid,
    h264: true,
  },
};

export const DEFAULT_DEVICE_KIND: DeviceKind = "android";

export const TRACKPAD_OPTIONS: TrackpadOptions = {
  tapMs: 250,
  doubleTapMs: 300,
  tapSlop: 8,
  screenFraction: 0.6,
  accelerationStart: 0.3,
  accelerationGain: 1.2,
  maxBoost: 2.5,
  scrollScale: 2,
};

export const DEFAULT_DESKTOP_POINTER_MODE: DesktopPointerMode = "touch";

export const DESKTOP_GESTURE_OPTIONS: DesktopGestureOptions = {
  tapMs: 250,
  doubleTapMs: 300,
  tapSlop: 10,
  longPressMs: 500,
  dragDelayMs: 120,
  pinchSlop: 24,
  stillSlop: 4,
  scrollSlop: 12,
};

export const DESKTOP_TRACKPAD_OPTIONS: TrackpadOptions = { ...TRACKPAD_OPTIONS, screenFraction: 1 };

export const DESKTOP_VIEW = {
  maxZoom: 8,
  /** The trackpad cursor pans a zoomed page when it gets this close (client px) to an edge. */
  followMargin: 24,
  wheelZoomPerPixel: 0.01,
  ringMs: 500,
} as const;

export const DESKTOP_INPUT = {
  /** A scroll started on the black bars lands this far (share of the frame) inside the nearest edge, off window borders. */
  scrollEdgeInset: 0.02,
  /** Finger travel (client px) per wheel notch. */
  scrollPixelsPerNotch: 28,
  wheelPixelsPerNotch: 100,
  wheelLinesPerNotch: 3,
  moveIntervalMs: 16,
  keyFrameIntervalMs: 1_000,
} as const;

/** Waits before each automatic reconnect; after the last one the page reports an error. */
export const DESKTOP_RECONNECT_DELAYS_MS: readonly number[] = [0, 1_000, 2_000, 5_000, 10_000, 10_000];
export const DESKTOP_STATS_INTERVAL_MS = 1_000;

/** The daemon ends the connection on purpose in these states: no automatic retry. */
export const DESKTOP_FINAL_STATES: ReadonlySet<DesktopViewState> = new Set<DesktopViewState>(["denied", "source-gone", "ended", "error"]);

export const DESKTOP_BADGE_STATES: Record<DesktopViewState, PageState> = {
  connecting: "connecting",
  waiting: "connecting",
  streaming: "connected",
  denied: "error",
  "source-gone": "disconnected",
  offline: "disconnected",
  reconnecting: "connecting",
  ended: "exited",
  error: "error",
};

export const DESKTOP_STATE_LABELS: Record<DesktopViewState, string> = {
  connecting: "Connecting…",
  waiting: "Waiting for the desktop to allow this device…",
  streaming: "Connected",
  denied: "The desktop did not allow this device",
  "source-gone": "This screen or window is no longer available",
  offline: "The desktop app is not connected",
  reconnecting: "Reconnecting…",
  ended: "The session ended",
  error: "Something went wrong",
};

export const DESKTOP_MODE_LABELS: Record<DesktopPointerMode, string> = { touch: "Touch", trackpad: "Trackpad", scroll: "Scroll" };

export const DESKTOP_LABELS = {
  title: "Remote desktop",
  missingSource: "No screen or window in the link.",
  connectionLost: "The connection was lost",
} as const;

export const MOUSE_BUTTONS: Record<MouseButton, { button: number; mask: number }> = {
  left: { button: 0, mask: 1 },
  right: { button: 2, mask: 2 },
};

export const TERMINAL_SEQUENCES: Record<Exclude<KeyId, "ctrl">, string> = {
  esc: "\x1b",
  tab: "\t",
  "ctrl-c": "\x03",
  left: "\x1b[D",
  up: "\x1b[A",
  down: "\x1b[B",
  right: "\x1b[C",
  pipe: "|",
  tilde: "~",
  slash: "/",
};

export const APPLICATION_CURSOR_SEQUENCES: Partial<Record<KeyId, string>> = {
  left: "\x1bOD",
  up: "\x1bOA",
  down: "\x1bOB",
  right: "\x1bOC",
};

export const KEYSYMS = {
  backspace: 0xff08,
  tab: 0xff09,
  enter: 0xff0d,
  escape: 0xff1b,
  home: 0xff50,
  left: 0xff51,
  up: 0xff52,
  right: 0xff53,
  down: 0xff54,
  pageUp: 0xff55,
  pageDown: 0xff56,
  end: 0xff57,
  delete: 0xffff,
  controlLeft: 0xffe3,
} as const;

export const VNC_KEYS: Record<Exclude<KeyId, "ctrl" | "ctrl-c">, { keysym: number; code: string }> = {
  esc: { keysym: KEYSYMS.escape, code: "Escape" },
  tab: { keysym: KEYSYMS.tab, code: "Tab" },
  left: { keysym: KEYSYMS.left, code: "ArrowLeft" },
  up: { keysym: KEYSYMS.up, code: "ArrowUp" },
  down: { keysym: KEYSYMS.down, code: "ArrowDown" },
  right: { keysym: KEYSYMS.right, code: "ArrowRight" },
  pipe: { keysym: 0x7c, code: "Backslash" },
  tilde: { keysym: 0x7e, code: "Backquote" },
  slash: { keysym: 0x2f, code: "Slash" },
};

export const HARDWARE_KEYS: Record<string, number> = {
  ArrowLeft: KEYSYMS.left,
  ArrowUp: KEYSYMS.up,
  ArrowRight: KEYSYMS.right,
  ArrowDown: KEYSYMS.down,
  Escape: KEYSYMS.escape,
  Tab: KEYSYMS.tab,
  Home: KEYSYMS.home,
  End: KEYSYMS.end,
  PageUp: KEYSYMS.pageUp,
  PageDown: KEYSYMS.pageDown,
  Delete: KEYSYMS.delete,
};

export const TEXT_INPUT_SENTINEL = "_";
export const TEXT_INPUT_RESET_LENGTH = 64;

export const MESSAGES = {
  connecting: "Connecting…",
  connected: "Connected",
  disconnected: "Disconnected",
  exited: "Session ended",
  missingTicket: "This page must be opened from the Tesseract app (no ticket in the link).",
  missingSession: "No terminal session in the link.",
  reconnectFromApp: "Reopen this page from the Tesseract app to reconnect.",
  passwordRequired: "The VNC server asked for a password, but none was provided.",
  reconnect: "Reconnect",
  keyboard: "Keyboard",
  androidTitle: "Android emulator",
  decoderFailed: "The video decoder failed; reconnect to stream JPEG instead",
} as const;

/** The strip the host shell daemon's terminal page shows so it is never mistaken for a sandbox terminal. */
export const HOST_STRIP_LABELS = {
  shell: "On this computer",
  claude: "Claude Code on this computer",
} as const;
