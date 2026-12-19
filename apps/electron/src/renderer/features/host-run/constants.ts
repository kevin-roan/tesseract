export const HOST_RUN_TARGET = "flutter-linux" as const;
export const HOST_RUN_POLL_MS = 1500;
export const HOST_RUN_DISPLAY_POLL_MS = 3000;
export const HOST_RUN_RUN_KEY = ["host-run", "app-run"] as const;
/** A placeholder, not a default: the run sends only the rows the user filled in. */
export const HOST_RUN_PLACEHOLDER_DEFINE = { name: "API_BASE_URL", value: "http://localhost:8000/api/v1" } as const;
export const HOST_RUN_MAX_DEFINES = 32;
export const DART_DEFINE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const HOST_RUN_LOG_TAIL = 500;
export const HOST_RUN_LOG_POLL_MS = 1000;
