import type { Scheme } from "../../shared/runtime";

export const MAIN_WINDOW = { width: 1240, height: 800, minWidth: 360, minHeight: 480 } as const;
export const ONBOARDING_WINDOW = { width: 880, height: 620, minWidth: 760, minHeight: 560 } as const;
export const HOST_TERMINAL_WINDOW = { width: 960, height: 640, minWidth: 480, minHeight: 320 } as const;
export const CHAT_WINDOW = { width: 760, height: 820, minWidth: 360, minHeight: 420 } as const;
export const CHAT_WINDOW_OFFSET = 32;
export const DEVICE_WINDOW = { width: 390, height: 780, minWidth: 260, minHeight: 360 } as const;
export const DEVICE_WINDOW_SCREEN_SHARE = 0.85;
export const TRANSPARENT_BACKGROUND = "#00000000";
export const TRAFFIC_LIGHT_POSITION = { x: 14, y: 14 } as const;
export const WINDOW_BACKGROUND: Record<Scheme, string> = { graphite: "#09090A", graphiteLight: "#F5F5F6" };
export const SNAPSHOT_SCREEN_PADDING = 200;
export const SNAPSHOT_IDLE_TIMEOUT_MS = 20_000;
export const PRELOAD_FILE = "../preload/index.cjs";
export const RENDERER_FILE = "../renderer/index.html";
