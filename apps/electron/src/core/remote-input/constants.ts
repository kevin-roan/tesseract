/** A pause longer than this starts a new burst, which raises the viewed window again. */
export const BURST_GAP_MS = 2_000;
export const WINDOW_BOUNDS_TTL_MS = 500;
/** Input waiting for a slow helper is dropped beyond this many events, moves first. */
export const MAX_QUEUED_EVENTS = 512;
export const HELPER_TIMEOUT_MS = 5_000;
export const HELPER_START_TIMEOUT_MS = 20_000;
export const COMMAND_TIMEOUT_MS = 5_000;
export const VIRTUAL_SCREEN_TTL_MS = 5_000;
export const DECIMAL_ID = /^\d{1,20}$/;
