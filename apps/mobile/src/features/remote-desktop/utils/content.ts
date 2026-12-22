import type { DesktopPointerMode, DesktopViewState } from "@tesseract/protocol";
import {
  AppWindowIcon,
  CaretDownIcon,
  CellSignalHighIcon,
  CellSignalLowIcon,
  CellSignalMediumIcon,
  CursorClickIcon,
  CursorIcon,
  EyeIcon,
  HandPointingIcon,
  KeyboardIcon,
  MonitorIcon,
  MouseScrollIcon,
  PictureInPictureIcon,
  SignOutIcon,
  type Icon,
} from "phosphor-react-native";

import type { HeaderAction } from "@/components/ui/header";

import type { DesktopAccess, DesktopBadge, NetworkQuality } from "../types";

type ActionTemplate = Omit<HeaderAction, "onPress">;

export const DESKTOP_COPY = {
  entry: "Screens & windows",
  title: "Screens & windows",
  screens: "Screens",
  windows: "Windows",
  noScreens: "No screens shared yet.",
  noWindows: "No windows are open.",
  loading: "Looking for screens…",
  retry: "Retry",
  primary: "Primary",
  count: (screens: number, windows: number) =>
    [`${screens} ${screens === 1 ? "screen" : "screens"}`, `${windows} ${windows === 1 ? "window" : "windows"}`].join(" · "),
  screensOnly: (screens: number) => `${screens} ${screens === 1 ? "screen" : "screens"}`,
  offlineTitle: "Desktop app not connected",
  offline: "Open Tesseract on your computer to share its screens and windows.",
  offTitle: "Remote desktop is off",
  off: "Remote desktop is turned off on the computer (Settings › Remote desktop).",
  captureTitle: "Screen capture not allowed",
  capture: "The computer doesn't let Tesseract capture the screen yet.",
  inputTitle: "View only on this computer",
  waylandTitle: "Windows are picked on the computer",
  wayland: "Wayland doesn't list windows. Open a screen, then choose a window in the dialog on the computer.",
  policyAsk: "The computer asks before each session.",
  policyView: "Viewing is allowed without asking; control needs approval.",
  policyControl: "Viewing and control are allowed without asking.",
  outdatedTitle: "Update Tesseract on the computer",
  outdated: "The host shell on this computer is from before remote desktop.",
  access: "What to open with",
  accessLabels: { control: "View and control", view: "View only" } satisfies Record<DesktopAccess, string>,
  float: (name: string) => `Float ${name}`,
  thumbnail: (name: string) => `Preview of ${name}`,
} as const;

export const DESKTOP_VIEW_COPY = {
  title: "Remote desktop",
  mode: "View or control",
  control: "Control",
  view: "View",
  pending: "Waiting for approval…",
  noInput: "Control isn't available on this computer.",
  keyboard: "Keyboard",
  disconnect: "Disconnect",
  float: "Float over the app",
  pointer: { touch: "Touch", trackpad: "Trackpad", scroll: "Scroll" } satisfies Record<DesktopPointerMode, string>,
  pointerLabel: (mode: string) => `Pointer: ${mode}. Switch mode`,
  quality: { good: "Good connection", fair: "Fair connection", poor: "Poor connection" },
  retry: "Reconnect",
  hideKeyboard: "Hide the keyboard",
  modifierLabel: (key: string) => `Hold ${key} for the next key`,
  meta: { darwin: "⌘", win32: "Win", linux: "Super" },
  combos: { copy: "Copy", paste: "Paste", cut: "Cut", undo: "Undo", selectAll: "Select all", switchApp: "Switch app" },
} as const;

export const DESKTOP_VIEW_STATES: Record<DesktopViewState, DesktopBadge> = {
  connecting: { label: "Connecting", tone: "warning" },
  waiting: { label: "Waiting for authorization", tone: "warning" },
  streaming: { label: "Connected", tone: "success" },
  denied: { label: "Denied", tone: "danger" },
  "source-gone": { label: "Screen sharing stopped", tone: "neutral" },
  offline: { label: "Desktop disconnected", tone: "danger" },
  reconnecting: { label: "Reconnecting", tone: "warning" },
  ended: { label: "Session ended", tone: "neutral" },
  error: { label: "Failed", tone: "danger" },
};

export const DESKTOP_ICONS = {
  entry: AppWindowIcon,
  float: PictureInPictureIcon,
  hideKeyboard: CaretDownIcon,
  screen: MonitorIcon,
  window: AppWindowIcon,
  access: { view: EyeIcon, control: CursorClickIcon } satisfies Record<DesktopAccess, Icon>,
  pointer: { touch: HandPointingIcon, trackpad: CursorIcon, scroll: MouseScrollIcon } satisfies Record<DesktopPointerMode, Icon>,
  quality: { good: CellSignalHighIcon, fair: CellSignalMediumIcon, poor: CellSignalLowIcon } satisfies Record<NetworkQuality, Icon>,
} as const;

export const DESKTOP_ACTIONS = {
  keyboard: { id: "keyboard", icon: KeyboardIcon, label: DESKTOP_VIEW_COPY.keyboard },
  disconnect: { id: "disconnect", icon: SignOutIcon, label: DESKTOP_VIEW_COPY.disconnect },
  float: { id: "float", icon: DESKTOP_ICONS.float, label: DESKTOP_VIEW_COPY.float },
} satisfies Record<string, ActionTemplate>;

export const DESKTOP_POLL_MS = 10_000;
