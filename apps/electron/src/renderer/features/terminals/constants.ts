import type { TerminalKind } from "@tesseract/protocol";
import type { IconName } from "../../theme/icons";
import type { Tone } from "../../theme/colors";
import type { ConnectionStatus } from "../../app/connection";
import { LAUNCH_LABELS, PANEL_LABELS, PLACEHOLDER_LABELS } from "./labels";
import type { PlaceholderModel, SessionState } from "./types";

export const TERMINAL_KINDS = ["shell", "claude"] as const satisfies readonly TerminalKind[];

export const KIND_ICONS: Record<string, IconName> = {
  shell: "terminal",
  claude: "agents",
};
export const DEFAULT_KIND_ICON: IconName = "terminal";
export interface LauncherConfig {
  kind: TerminalKind;
  icon: IconName;
  label: string;
  tooltip: string;
}

export const LAUNCHERS: readonly LauncherConfig[] = [
  { kind: "shell", icon: "terminal", label: LAUNCH_LABELS.shell, tooltip: LAUNCH_LABELS.shellTooltip },
  { kind: "claude", icon: "agents", label: LAUNCH_LABELS.claude, tooltip: LAUNCH_LABELS.claudeTooltip },
];

export const SANDBOX_PLACEHOLDER: PlaceholderModel = {
  title: PLACEHOLDER_LABELS.title,
  message: PLACEHOLDER_LABELS.message,
  primaryLabel: PLACEHOLDER_LABELS.shell,
  primaryKind: "shell",
  secondaryLabel: PLACEHOLDER_LABELS.claude,
  secondaryKind: "claude",
};

export const PROJECT_PANEL_PLACEHOLDER: PlaceholderModel = {
  title: PANEL_LABELS.emptyTitle,
  message: PANEL_LABELS.emptyMessage,
  primaryLabel: PLACEHOLDER_LABELS.shell,
  primaryKind: "shell",
  secondaryLabel: PLACEHOLDER_LABELS.claude,
  secondaryKind: "claude",
};

export const PANEL_SIZE = {
  bottom: { default: 320, min: 140, minContent: 160 },
  left: { default: 560, min: 280, minContent: 320 },
  right: { default: 560, min: 280, minContent: 320 },
} as const;

export const MIN_PANE_SHARE = 0.1;
export const PANE_RESIZE_STEP_PX = 40;
export const PANE_RESIZE_FALLBACK_SHARE = 0.05;

/** Where the keyboard goes in the part of the screen beside the terminal panel, best first. */
export const MAIN_FOCUS_SELECTORS = ["[data-pane-focus]", "[data-composer] textarea"] as const;
export const TERMINAL_PANE_SELECTOR = "[data-terminal-pane]";
export const MAIN_PANE_ID = "main";

export const LIST_REFRESH_MS = { visible: 10_000, hidden: 60_000 } as const;
export const WORKSPACE_ICON: IconName = "sandbox";
export const PROJECT_ICON: IconName = "project";

export const STATE_TONES: Record<SessionState, Tone> = {
  connecting: "info",
  open: "success",
  reconnecting: "warning",
  exited: "neutral",
  closed: "danger",
  unavailable: "danger",
};

export const INPUT_STATES: readonly SessionState[] = ["open", "connecting", "reconnecting"];

export const SPLIT = {
  minSidebar: 240,
  maxSidebar: 320,
  observed: 300,
  minContent: 280,
  collapseAt: 560,
} as const;

export const MAX_ATTACHED = 6;
export const INPUT_QUEUE_CAP = 65_536;
export const RESIZE_DEBOUNCE_MS = 90;
export const TIME_TICK_MS = 30_000;
export const RECONNECT_DELAY_MS = { min: 1_000, max: 30_000 } as const;

export const FALLBACK_GRID = { cols: 100, rows: 30 } as const;
export const ESTIMATE_CELL = { width: 8.4, height: 16 } as const;

export const FONT_SIZE = { default: 14, min: 8, max: 36, step: 1 } as const;
export const TERMINAL_PADDING_PX = 10;
export const PICKER_NAME_MAX = 32;

export const RELATIVE_SECONDS = { justNow: 45, minute: 60, hour: 3_600, day: 86_400, week: 604_800 } as const;

export const SHIFT_ENTER_SEQUENCE = "\x1b\r";
export const HIDE_CURSOR_SEQUENCE = "\x1b[?25l";

export const TERMINALS_QUERY_KEYS = {
  list: ["terminals", "list"] as const,
};

export const CONNECTION_EMPTY_ICONS: Record<Exclude<ConnectionStatus, "online">, IconName> = {
  unconfigured: "sandbox",
  discovering: "sandbox",
  connecting: "sandbox",
  offline: "offline",
  unauthorized: "warning",
  incompatible: "warning",
};
