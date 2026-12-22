export const RECONNECT_MIN_MS = 1_000;
export const RECONNECT_MAX_MS = 30_000;
export const RECONNECT_FACTOR = 2;
export const TICKET_TIMEOUT_MS = 5_000;
/** The daemon pings every 15 s; a socket silent for this long is dead. */
export const SILENCE_TIMEOUT_MS = 60_000;
/** On Wayland the portal's picker chooses the screen, so one placeholder stands for it. */
export const PORTAL_SOURCE_ID = "screen:portal:0";
export const DEFAULT_PUBLISHER_CODECS = ["h264", "jpeg"] as const;
/** The daemon closes with this when a newer publisher took over; reconnecting would only take it back and forth. */
export const REPLACED_CLOSE_CODE = 4000;
/** A phone that goes to the background and comes back within this time keeps what it was granted. */
export const GRANT_MEMORY_MS = 2 * 60_000;
