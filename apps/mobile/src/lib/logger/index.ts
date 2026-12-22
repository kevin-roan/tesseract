export type LogLevel = "debug" | "info" | "warn" | "error";

export type LogEntry = { at: number; level: LogLevel; scope: string; message: string; data?: string };

export type Logger = Record<LogLevel, (message: string, data?: unknown) => void>;

type Listener = (entry: LogEntry) => void;

const MAX_ENTRIES = 4000;
const MAX_DATA_LENGTH = 2000;

const entries: LogEntry[] = [];
const listeners = new Set<Listener>();

function describe(value: unknown): string {
  if (value instanceof Error) return value.stack ? `${value.name}: ${value.message}\n${value.stack}` : `${value.name}: ${value.message}`;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, (_key, item: unknown) => (item instanceof Error ? `${item.name}: ${item.message}` : item));
  } catch {
    return String(value);
  }
}

function clip(text: string): string {
  return text.length > MAX_DATA_LENGTH ? `${text.slice(0, MAX_DATA_LENGTH)}…` : text;
}

function record(level: LogLevel, scope: string, message: string, data?: unknown): void {
  const entry: LogEntry = { at: Date.now(), level, scope, message };
  if (data !== undefined) entry.data = clip(describe(data));
  entries.push(entry);
  if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
  for (const listener of listeners) {
    try {
      listener(entry);
    } catch {
      // A failing sink must never break the code that logged.
    }
  }
}

/** On-device diagnostics: kept in memory (and on disk once `initLogStorage` runs) until sent from Settings › About. */
export function createLogger(scope: string): Logger {
  return {
    debug: (message, data) => record("debug", scope, message, data),
    info: (message, data) => record("info", scope, message, data),
    warn: (message, data) => record("warn", scope, message, data),
    error: (message, data) => record("error", scope, message, data),
  };
}

export function formatEntry(entry: LogEntry): string {
  const head = `${new Date(entry.at).toISOString()} ${entry.level.toUpperCase().padEnd(5)} [${entry.scope}] ${entry.message}`;
  return entry.data === undefined ? head : `${head} ${entry.data}`;
}

export function logEntries(): readonly LogEntry[] {
  return entries;
}

export function onLogEntry(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let consoleCaptured = false;

/** Copies `console.warn` and `console.error` into the log; they still print as before. */
export function captureConsole(): void {
  if (consoleCaptured) return;
  consoleCaptured = true;
  const wrap = (level: "warn" | "error") => {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      record(level, "console", args.map(describe).join(" "));
      original(...args);
    };
  };
  wrap("warn");
  wrap("error");
}

export function clearLogEntries(): void {
  entries.length = 0;
}
