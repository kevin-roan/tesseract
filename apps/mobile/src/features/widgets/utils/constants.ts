export const WIDGET_TASK_LIMIT = 6;
export const WIDGET_CHAT_LIMIT = 6;
export const WIDGET_TITLE_MAX = 90;
export const WIDGET_HISTORY_POINTS = 32;
export const WIDGET_USAGE_DAYS = 7;
export const WIDGET_WRITE_THROTTLE_MS = 10_000;
export const WIDGET_LIMITS_REFRESH_MS = 5 * 60_000;

export const WIDGET_COPY = {
  working: "Working",
  waiting: "Waiting for your answer",
  running: "Running",
  queued: "Queued",
  session: "Session",
  weekly: "Week",
  weeklyOpus: "Opus week",
  weeklySonnet: "Sonnet week",
  cpu: "CPU",
  memory: "Memory",
  disk: "Disk",
} as const;
