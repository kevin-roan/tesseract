import type { Tone } from "../../theme/colors";

export const AGENT_FILTERS = ["all", "running", "attention", "archived"] as const;
export type AgentFilter = (typeof AGENT_FILTERS)[number];

export const DETAIL_VIEWS = ["empty", "new", "conversation", "session"] as const;
export type DetailView = (typeof DETAIL_VIEWS)[number];

export const FINAL_STATES = ["succeeded", "failed", "cancelled"] as const;
export const ATTENTION_KINDS = ["needs_input", "permission"] as const;
export const TERMINAL_SOURCES = ["terminal", "cli"] as const;

export const NEW_SUBROUTE = "new";
export const SEARCH_KEYS = { filter: "filter", search: "search" } as const;
export const TITLE_LIMIT = 80;
export const CONTINUES_TITLE_LIMIT = 60;
export const SHORT_ID_LENGTH = 8;
export const META_SEPARATOR = " · ";
export const NO_PROJECT_KEY = "";
export const ALL_PROJECTS_KEY = "__all__";
export const DEFAULT_MODEL_KEY = "";
export const DEFAULT_EFFORT_KEY = "";
export const BADGE_MAX = 99;

export const RUNS_INTERVAL_MS = 10_000;
export const RUNS_HIDDEN_INTERVAL_MS = 60_000;
export const DETAILS_INTERVAL_MS = 30_000;
export const SESSION_LIVE_INTERVAL_MS = 3000;
export const TIME_TICK_MS = 30_000;
export const INBOX_LIMIT = 100;
export const SESSIONS_LIMIT = 50;
export const SLASH_COMMANDS_STALE_MS = 30_000;
export const FILE_MENTIONS = { limit: 8, debounceMs: 120, staleMs: 10_000 } as const;
export const SLASH_PREFIX = "/";
/** Handled by the app, not sent to Claude: starts a new chat in the same project. */
export const CLEAR_COMMAND = "/clear";
export const NEW_WINDOW_COMMAND = "/new";

export const BREAKPOINTS = { compact: 1180 } as const;

export const SHELL_POLL_INTERVAL_MS = 2000;

export const AGENTS_QUERY_KEYS = {
  runs: ["agents", "runs"] as const,
  allRuns: ["agents", "runs", "all"] as const,
  archived: ["agents", "runs", "archived"] as const,
  allArchived: ["agents", "runs", "archived", "all"] as const,
  runDetail: (id: string) => ["agents", "runs", "detail", id] as const,
  inbox: ["agents", "inbox"] as const,
  sessions: ["agents", "sessions"] as const,
  sessionMessages: (sessionId: string) => ["agents", "sessions", sessionId, "messages"] as const,
  slashCommands: ["agents", "slash-commands"] as const,
  fileMentions: (projectId: string, query: string) => ["agents", "file-mentions", projectId, query] as const,
  shells: (runId: string) => ["agents", "shells", runId] as const,
  shellLog: (runId: string, shellId: string) => ["agents", "shells", runId, shellId, "log"] as const,
  projects: ["projects"] as const,
};

export const MISSING_HISTORY_STALE_MS = 60_000;

export const OPENCODE_MODELS_KEY = ["agents", "opencode-models"] as const;
/** opencode's model list changes only when providers are added on the host. */
export const OPENCODE_MODELS_STALE_MS = 60_000;
export const PROVIDERS_SECTION = "providers";

export const FRAMEWORK_LOGOS: Readonly<Record<string, string | null>> = {
  expo: "react",
  "react-native": "react",
  electron: "electron",
  vite: "vite",
  next: "nextdotjs",
  node: "javascript",
  android: "android",
  python: "python",
  flutter: "flutter",
  unknown: null,
};

export const TIME_UNITS = { minute: 60, hour: 3600, day: 86_400, week: 604_800 } as const;
export const RELATIVE_JUST_NOW_S = 45;

export const STATE_TONES: Readonly<Record<string, Tone>> = {
  running: "info",
  succeeded: "success",
  failed: "danger",
  cancelled: "neutral",
};

export const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB", "PB"] as const;
export const BYTE_STEP = 1024;

export const UPLOAD_TIMEOUT_MS = 120_000;
export const FALLBACK_MIME_TYPE = "application/octet-stream";
export const PNG_MIME_TYPE = "image/png";
export const UPLOAD_FALLBACK_NAME = "file";
export const ATTACH_TOAST_TIMEOUT_MS = 5000;
export const DRAFT_KEY_RANDOM_CHARS = 6;

export const QUICK_RUNS = { storageKey: "tesseract.quick-runs", limit: 50 } as const;
export const SEEN_RUNS = { storageKey: "tesseract.seen-runs", limit: 500 } as const;
export const PREVIOUS_CHATS = { storageKey: "tesseract.previous-chats", limit: 200 } as const;
