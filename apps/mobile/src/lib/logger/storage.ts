import { Directory, File, Paths } from "expo-file-system";

import { formatEntry, logEntries, onLogEntry } from "./index";

const LOG_DIR = "logs";
const SESSION_FILE = "session.log";
const PREVIOUS_FILE = "previous.log";
const FLUSH_DELAY_MS = 1_000;
const MAX_SESSION_BYTES = 2 * 1024 * 1024;

let started = false;
let pending: string[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

const logFile = (name: string) => new File(Paths.document, LOG_DIR, name);

function ensureDirectory(): void {
  const folder = new Directory(Paths.document, LOG_DIR);
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
}

function readText(file: File): string {
  try {
    return file.exists ? file.textSync() : "";
  } catch {
    return "";
  }
}

function flush(): void {
  timer = null;
  if (pending.length === 0) return;
  const lines = pending;
  pending = [];
  try {
    const session = logFile(SESSION_FILE);
    if (session.exists && session.size > MAX_SESSION_BYTES) {
      session.write(`${logEntries().map(formatEntry).join("\n")}\n`);
      return;
    }
    if (!session.exists) session.create();
    session.write(`${lines.join("\n")}\n`, { append: true });
  } catch {
    // Logging to disk is best effort; the entries stay in memory.
  }
}

/**
 * Keeps the log on disk so it survives the app being closed: the last session moves to `previous.log` at launch,
 * which is what tells what happened before a relaunch fixed something.
 */
export function initLogStorage(): void {
  if (started) return;
  started = true;
  try {
    ensureDirectory();
    const session = logFile(SESSION_FILE);
    const previous = readText(session);
    if (previous) logFile(PREVIOUS_FILE).write(previous);
    if (session.exists) session.delete();
  } catch {
    // Without storage the log still lives in memory.
  }
  pending = logEntries().map(formatEntry);
  onLogEntry((entry) => {
    pending.push(formatEntry(entry));
    timer ??= setTimeout(flush, FLUSH_DELAY_MS);
  });
  timer ??= setTimeout(flush, FLUSH_DELAY_MS);
}

/** Writes what is unsaved now, e.g. before the log is sent. */
export function flushLogs(): void {
  if (timer) clearTimeout(timer);
  flush();
}

/** The previous session's log, if the app was relaunched since. */
export function previousSessionLog(): string {
  return readText(logFile(PREVIOUS_FILE));
}
