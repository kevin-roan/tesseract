import type { AgentRunMode } from "@tesseract/protocol";
import type { CliPrefs, DiffLayout, PaletteCommand, SettingSection, TerminalColors, Toast } from "./types";

export const MODE_COLOR_KEY = {
  plan: "cyan",
  acceptEdits: "yellow",
  bypassPermissions: "green",
} as const satisfies Record<AgentRunMode, "cyan" | "yellow" | "green">;

export const TOAST_COLOR_KEY = {
  info: "blue",
  success: "green",
  warn: "yellow",
  error: "red",
} as const satisfies Record<Toast["kind"], "blue" | "green" | "yellow" | "red">;

export const CLI_PREF_KEYS = {
  diffLayout: "cliDiffLayout",
  sidebarOpen: "cliSidebar",
  showThinking: "cliShowThinking",
  showTools: "cliShowTools",
  followNvimPalette: "cliFollowNvimPalette",
  defaultMode: "cliDefaultMode",
  nvimTheme: "cliNvimTheme",
  terminalTheme: "cliTerminalTheme",
} as const satisfies Record<keyof CliPrefs, string>;

export const DEFAULT_CLI_PREFS: CliPrefs = {
  diffLayout: "split",
  sidebarOpen: true,
  showThinking: false,
  showTools: true,
  followNvimPalette: false,
  defaultMode: "bypassPermissions",
  nvimTheme: false,
  terminalTheme: true,
};

export const DIFF_LAYOUTS: readonly DiffLayout[] = ["split", "unified"];

export const AGENT_MODE_CYCLE: readonly AgentRunMode[] = ["plan", "acceptEdits", "bypassPermissions"];

export const SETTING_SECTIONS: readonly SettingSection[] = [
  "appearance",
  "chat",
  "keybindings",
  "providers",
  "accounts",
  "voice",
  "system",
  "machines",
];

export const LAYOUT = {
  minWidth: 40,
  minHeight: 12,
  sidebarBreakpoint: 96,
  sidebarWidth: 28,
  sidebarMinWidth: 22,
  sidebarMaxWidth: 36,
  diffSidebarBreakpoint: 80,
  diffSidebarWidth: 30,
  composerMinRows: 1,
  composerMaxRows: 6,
  autocompleteMaxRows: 8,
  modalMaxWidth: 88,
  modalMaxHeight: 28,
  toastDurationMs: 3200,
  tickIntervalMs: 120,
  leaderTimeoutMs: 1500,
  vimEscapeTimeoutMs: 250,
  searchDebounceMs: 180,
  diffRefreshMs: 4000,
  maxPromptHistory: 100,
  maxUndoEntries: 100,
  maxPatchLines: 12_000,
  maxInlineDiffChars: 600,
  toolPreviewLines: 6,
  toolPreviewChars: 240,
} as const;

export const GLYPHS = {
  brand: "◆",
  user: "▸",
  assistant: "◆",
  bullet: "•",
  attachment: "▣",
  active: "▸",
  checked: "✓",
  unchecked: "○",
  boxChecked: "[x]",
  boxUnchecked: "[ ]",
  dot: "●",
  dotEmpty: "○",
  caret: "›",
  expanded: "▾",
  collapsed: "▸",
  vertical: "│",
  horizontal: "─",
  dashed: "╎",
  barLeft: "▌",
  topLeft: "┌",
  topRight: "┐",
  bottomLeft: "└",
  bottomRight: "┘",
  branch: "",
  up: "↑",
  down: "↓",
  spinner: ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const,
} as const;

export const PALETTE_ENV = "TESSERACT_PALETTE_FILE";
export const NVIM_THEME_ID = "nvim" as const;
export const TERMINAL_THEME_ID = "terminal" as const;

export const TERMINAL_COLOR_INDEX = { red: 1, green: 2, yellow: 3, blue: 4, purple: 5, cyan: 6 } as const;
export const TERMINAL_BRIGHT_OFFSET = 8;
export const TERMINAL_PALETTE_INDEXES: readonly number[] = Object.values(TERMINAL_COLOR_INDEX).flatMap((index) => [
  index,
  index + TERMINAL_BRIGHT_OFFSET,
]);
export const TERMINAL_MIN_CONTRAST = 3;
export const TERMINAL_PROBE_TIMEOUT_MS = 250;
export const DA1_QUERY = "\x1b[c";
export const EMPTY_TERMINAL_COLORS: TerminalColors = { fg: null, bg: null, palette: {} };

export const CLIPBOARD_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
export const CLIPBOARD_TIMEOUT_MS = 5000;
export const MAX_PASTED_PATHS_LENGTH = 8192;

export const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  italic: "\x1b[3m",
  underline: "\x1b[4m",
  inverse: "\x1b[7m",
  strike: "\x1b[9m",
  altEnter: "\x1b[?1049h",
  altLeave: "\x1b[?1049l",
  cursorHide: "\x1b[?25l",
  cursorShow: "\x1b[?25h",
  pasteOn: "\x1b[?2004h",
  pasteOff: "\x1b[?2004l",
  mouseOn: "\x1b[?1000h\x1b[?1006h",
  mouseOff: "\x1b[?1006l\x1b[?1000l",
  clearScreen: "\x1b[2J\x1b[H",
  clearLine: "\x1b[2K",
  syncStart: "\x1b[?2026h",
  syncEnd: "\x1b[?2026l",
} as const;

export const EVERFOREST_HARD_FALLBACK = {
  bg: "#2b3339",
  bg_dim: "#232a2e",
  bg1: "#323c41",
  bg_hl: "#3a454a",
  gutter: "#445055",
  fg: "#d3c6aa",
  comment: "#859289",
  silver: "#9da9a0",
  grey0: "#7a8478",
  red: "#e67e80",
  orange: "#e69875",
  yellow: "#ddbc7f",
  green: "#a7c080",
  aqua: "#83c092",
  blue: "#7fbbb3",
  purple: "#d699b6",
} as const;

export const PALETTE_COMMANDS: readonly PaletteCommand[] = [
  { id: "new-chat", label: "New chat", section: "Session", shortcut: "Ctrl+N", slash: "/new" },
  { id: "sessions", label: "Switch or search sessions", section: "Session", shortcut: "Ctrl+S", slash: "/sessions" },
  { id: "projects", label: "Switch project / browse folder", section: "Project", shortcut: "Ctrl+O", slash: "/projects" },
  { id: "diff", label: "Open diff view", section: "Git", shortcut: "Ctrl+X d", slash: "/diff" },
  { id: "git-commit", label: "Commit changes", section: "Git", slash: "/commit" },
  { id: "git-pull", label: "Git pull", section: "Git", slash: "/pull" },
  { id: "git-push", label: "Git push", section: "Git", slash: "/push" },
  { id: "model", label: "Select model", section: "Agent", shortcut: "Ctrl+X m", slash: "/model" },
  { id: "provider", label: "Select provider", section: "Agent", slash: "/provider" },
  { id: "mode", label: "Cycle or pick mode", section: "Agent", shortcut: "Tab", slash: "/mode" },
  { id: "effort", label: "Select reasoning effort", section: "Agent", slash: "/effort" },
  { id: "account", label: "Select Claude account", section: "Agent", slash: "/account" },
  { id: "fork", label: "Fork current chat", section: "Session", shortcut: "Ctrl+X f", slash: "/fork" },
  { id: "brain", label: "Brain contexts", section: "Session", slash: "/brain" },
  { id: "copy-session", label: "Copy session to another account", section: "Session", slash: "/copy" },
  { id: "paste-image", label: "Attach image from clipboard", section: "Session", shortcut: "Ctrl+V" },
  { id: "theme", label: "Select theme", section: "Appearance", shortcut: "Ctrl+X t", slash: "/theme" },
  { id: "settings", label: "Settings & configuration", section: "Config", shortcut: "Ctrl+X s", slash: "/settings" },
  { id: "sidebar", label: "Toggle sidebar", section: "View", shortcut: "Ctrl+B", slash: "/sidebar" },
  { id: "thinking", label: "Toggle thinking blocks", section: "View", slash: "/thinking" },
  { id: "tools", label: "Toggle tool details", section: "View", slash: "/tools" },
  { id: "vim", label: "Toggle Vim mode", section: "Config", slash: "/vim" },
  { id: "clear", label: "Clear screen / reset view", section: "View", shortcut: "Ctrl+L", slash: "/clear" },
  { id: "status", label: "Show connection status", section: "System", slash: "/status" },
  { id: "pair", label: "Show pairing link", section: "System", slash: "/pair" },
  { id: "refresh", label: "Refresh projects, git & providers", section: "System", slash: "/refresh" },
  { id: "help", label: "Keyboard shortcuts & help", section: "System", shortcut: "Ctrl+X ?", slash: "/help" },
  { id: "quit", label: "Quit Tesseract CLI", section: "System", shortcut: "Ctrl+X q", slash: "/quit" },
];
