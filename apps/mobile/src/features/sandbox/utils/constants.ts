import { LIMITS, type InputMode } from "@tesseract/protocol";

export const STATUS_REFRESH_INTERVAL_MS = 10_000;
export const PORTS_REFRESH_INTERVAL_MS = 5_000;
export const WINDOWS_REFRESH_INTERVAL_MS = 3_000;
export const GIT_CHANGES_REFRESH_INTERVAL_MS = 15_000;
export const SHELLS_REFRESH_INTERVAL_MS = 2_000;
export const RECEIVED_FILES_REFRESH_INTERVAL_MS = 30_000;
export const UNSYNCED_REFRESH_INTERVAL_MS = 60_000;
export const LIST_PREVIEW_LIMIT = 5;
export const ACTIVITY_LIMIT = 20;
export const ACTIVITY_FEED_LIMIT = 20;
export const LOG_BUFFER_LIMIT = LIMITS.logRingBufferLines;
export const AGENT_EVENT_LIMIT = 5000;
export const STREAM_FLUSH_INTERVAL_MS = 80;
export const PAIRING_TIMEOUT_MS = 10_000;
/** How long signing out waits for the computers to drop this phone's push tokens. */
export const PUSH_WITHDRAW_TIMEOUT_MS = 3_000;
export const TERMINAL_DEFAULT_SIZE = { cols: 80, rows: 24 } as const;
export const DEFAULT_PACKAGE_MANAGER = "npm";
export const SANDBOX_STORE_NAME = "tesseract.sandboxes";
export const SANDBOX_STORE_VERSION = 1;
export const TOKEN_KEY_PREFIX = "tesseract.sandbox.";
export const TOKEN_KEY_SUFFIX = ".token";
export const SANDBOX_ID_PREFIX = "sbx_";
export const GIT_PREVIEW = { files: 8, commits: 3 } as const;
export const PROJECTS_ROOT = "/workspace/projects";
export const MAX_GIT_URL_LENGTH = 2048;
export const STREAM_RECONNECT_LIMIT = 5;
export const PAGE_RECONNECT_LIMIT = 4;
/** WebKit killing the page process twice in a row means memory pressure; stop rebuilding it and let the user retry. */
export const PAGE_TERMINATE_LIMIT = 2;
export const PAGE_RECONNECT_DELAY_MS = { minDelayMs: 1_000, maxDelayMs: 8_000 } as const;
export const DISPLAY_STORE_NAME = "tesseract.display";
export const DISPLAY_STORE_VERSION = 1;
export const SCRIPT_BOOKMARKS_STORE_NAME = "tesseract.script-bookmarks";
export const SCRIPT_BOOKMARKS_STORE_VERSION = 1;
export const DEFAULT_INPUT_MODE = "trackpad" satisfies InputMode;
export const UPLOAD_TIMEOUT_MS = 120_000;
/** Checking providers starts every CLI and waits for it. */
export const PROVIDER_CHECK_TIMEOUT_MS = 90_000;
export const RESOURCE_HISTORY_STORE_NAME = "tesseract.resource-history";
export const RESOURCE_HISTORY_STORE_VERSION = 1;
/** Backoff ceiling of the events socket, so a returning computer is noticed within seconds. */
export const EVENTS_MAX_RECONNECT_DELAY_MS = 8_000;
/** Failed events reconnects before the tailnet forwards are rebuilt, and before the node itself is restarted. */
export const EVENTS_DROPS_BEFORE_RECOVERY = 3;
export const EVENTS_DROPS_BEFORE_RESTART = 6;
/**
 * After the app comes back to the foreground, how long the events socket gets to say hello before the tailnet node is
 * restarted. A dead path otherwise hangs until the idle timeout.
 */
export const EVENTS_RESUME_CHECK_MS = 4_000;
/** iOS suspends the app seconds after it leaves the screen and may kill its sockets; past this the tailnet is refreshed. */
export const EVENTS_SUSPENDED_AFTER_MS = 5_000;
