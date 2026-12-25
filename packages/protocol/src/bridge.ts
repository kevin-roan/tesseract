/**
 * postMessage names between the controller's /ui pages and the app embedding them
 * (react-native-webview on phones, an iframe on web). Kept free of zod so the
 * browser pages can import it without pulling in the schemas.
 */
export const PAGE_MESSAGES = {
  terminalState: "terminal-state",
  terminalNeedTicket: "terminal-need-ticket",
  vncState: "vnc-state",
  vncNeedTicket: "vnc-need-ticket",
  vncAction: "vnc-action",
  androidState: "android-state",
  androidNeedTicket: "android-need-ticket",
  iosState: "ios-state",
  iosNeedTicket: "ios-need-ticket",
  desktopState: "desktop-state",
  desktopNeedTicket: "desktop-need-ticket",
  desktopCommand: "tesseract-desktop-command",
  deviceCommand: "tesseract-device-command",
  reconnect: "tesseract-reconnect",
  inputMode: "tesseract-input-mode",
  insets: "tesseract-insets",
  immersive: "tesseract-immersive",
  paste: "tesseract-paste",
} as const;
export type PageMessageType = (typeof PAGE_MESSAGES)[keyof typeof PAGE_MESSAGES];

/** Values of `state` in `*-state` messages. */
export const PAGE_STATES = ["connecting", "connected", "disconnected", "exited", "error"] as const;
export type PageState = (typeof PAGE_STATES)[number];

/** How touches on the VNC page drive the remote pointer: a laptop-style touchpad or direct touch. */
export const INPUT_MODES = ["trackpad", "touch"] as const;
export type InputMode = (typeof INPUT_MODES)[number];

/** Payload of `tesseract-insets`: CSS px the app's floating chrome covers at the top and bottom of the page. */
export type PageInsets = { top: number; bottom: number };

/** Values of `action` in `vnc-action` messages. */
export const VNC_ACTIONS = ["browser", "paste"] as const;
export type VncAction = (typeof VNC_ACTIONS)[number];

/**
 * `desktop-state` payload the `/ui/desktop` page posts to the app (on every change). `state` is a
 * `DesktopViewState`; `stats` refreshes about once a second while streaming.
 */
export type DesktopPageState = {
  state: string;
  control: boolean;
  controlPending: boolean;
  /** Input works on the computer (false → `inputReason`). */
  input: boolean;
  inputReason: string | null;
  message: string | null;
  sourceName: string | null;
  deviceName: string | null;
  width: number | null;
  height: number | null;
  stats: { fps: number; kbps: number; rttMs: number | null; dropped: number } | null;
};

/** How touches drive the desktop pointer: direct (tap where you touch) or a trackpad (relative cursor). */
export const DESKTOP_POINTER_MODES = ["touch", "trackpad", "scroll"] as const;
export type DesktopPointerMode = (typeof DESKTOP_POINTER_MODES)[number];

/**
 * App → page commands: native `window.tesseract.desktop(command)`, web `{ type: "tesseract-desktop-command", command }`.
 */
export type DesktopPageCommand =
  | { kind: "request-control" }
  | { kind: "release-control" }
  | { kind: "pointer-mode"; mode: DesktopPointerMode }
  | { kind: "keyboard"; open: boolean }
  | { kind: "key"; key: string; modifiers: string[] }
  | { kind: "text"; text: string }
  | { kind: "zoom-reset" };

/** Hardware keys an app toolbar can press on the Android and iOS screen pages. */
export const DEVICE_PAGE_KEYS = ["back", "home", "app_switch", "power"] as const;
export type DevicePageKey = (typeof DEVICE_PAGE_KEYS)[number];

/** `android-state` / `ios-state` payload. Pages from before `DevicePageCommand` send only `state` and `reason`. */
export type DevicePageState = {
  state: PageState;
  /** The page takes `DevicePageCommand`s, so the app can draw the key bar itself. */
  commands: boolean;
  reason: string | null;
  deviceName: string | null;
  width: number | null;
  height: number | null;
};

/**
 * App → page commands: native `window.tesseract.device(command)`, web `{ type: "tesseract-device-command", command }`.
 * `key-bar` shows or hides the page's own key bar.
 */
export type DevicePageCommand =
  | { kind: "key-bar"; visible: boolean }
  | { kind: "key"; key: DevicePageKey }
  | { kind: "rotate" }
  | { kind: "keyboard"; open: boolean };
