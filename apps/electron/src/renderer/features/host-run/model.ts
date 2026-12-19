import type { AppRun, AppRunAction, DisplayStatus, HostDisplayStatus } from "@tesseract/protocol";
import { DART_DEFINE_NAME, HOST_RUN_MAX_DEFINES } from "./constants";
import { HOST_RUN_LABELS } from "./labels";
import type { DefineRow, HostRunForm, HostRunRequest } from "./types";

const ACTIVE_STATES: ReadonlySet<AppRun["state"]> = new Set(["starting", "ready"]);

export function isRunActive(run: AppRun | null): boolean {
  return run !== null && ACTIVE_STATES.has(run.state);
}

/**
 * Shell-like splitting without a shell: whitespace separates, single quotes keep everything literal,
 * double quotes keep spaces (backslash escapes `"` and `\\`), a bare backslash escapes the next character.
 * Returns the message to show for an unterminated quote or a trailing backslash.
 */
export function parseArgs(text: string): string[] | string {
  const args: string[] = [];
  let current = "";
  let inToken = false;
  let quote: "'" | '"' | null = null;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (quote === "'") {
      if (char === "'") quote = null;
      else current += char;
    } else if (quote === '"') {
      if (char === '"') quote = null;
      else if (char === "\\" && (text[i + 1] === '"' || text[i + 1] === "\\")) current += text[(i += 1)]!;
      else current += char;
    } else if (char === "'" || char === '"') {
      quote = char;
      inToken = true;
    } else if (char === "\\") {
      if (i + 1 >= text.length) return HOST_RUN_LABELS.trailingBackslash;
      current += text[(i += 1)]!;
      inToken = true;
    } else if (/\s/.test(char)) {
      if (inToken) args.push(current);
      current = "";
      inToken = false;
    } else {
      current += char;
      inToken = true;
    }
  }
  if (quote) return HOST_RUN_LABELS.unterminatedQuote(quote);
  if (inToken) args.push(current);
  return args;
}

export function splitArgs(text: string): string[] {
  const parsed = parseArgs(text);
  return typeof parsed === "string" ? text.split(/\s+/).filter(Boolean) : parsed;
}

/** Rows with an empty name are ignored (a blank row is how the form starts). */
export function filledDefines(rows: readonly DefineRow[]): DefineRow[] {
  return rows.filter((row) => row.name.trim() !== "");
}

/** Returns the request, or the message to show. */
export function buildRequest(form: HostRunForm): HostRunRequest | string {
  const folder = form.folder.trim();
  if (!folder) return HOST_RUN_LABELS.needFolder;
  const rows = filledDefines(form.defines);
  if (rows.length > HOST_RUN_MAX_DEFINES) return HOST_RUN_LABELS.tooMany;
  const dartDefines: Record<string, string> = {};
  for (const row of rows) {
    const name = row.name.trim();
    if (!DART_DEFINE_NAME.test(name)) return HOST_RUN_LABELS.badName(name);
    if (name in dartDefines) return HOST_RUN_LABELS.duplicateName(name);
    dartDefines[name] = row.value;
  }
  const args = parseArgs(form.args);
  if (typeof args === "string") return args;
  return { folder, dartDefines, args };
}

/** The shape the shared VNC session expects; the VNC password (when the host display has one) is passed to noVNC; the ticket authorizes the stream. */
export function toDisplayStatus(status: HostDisplayStatus): DisplayStatus {
  return {
    display: "host",
    available: status.available,
    width: status.width > 0 ? status.width : null,
    height: status.height > 0 ? status.height : null,
    vnc: { available: status.vnc.available, port: 5900, password: status.password ?? null },
    webPath: "/ui/vnc",
  };
}

/** Actions the page offers as buttons; the run says which of them it supports. */
export const HOST_RUN_BUTTON_ACTIONS = ["reload", "restart"] as const satisfies readonly AppRunAction[];
export type HostRunButtonAction = (typeof HOST_RUN_BUTTON_ACTIONS)[number];

export function availableActions(run: Pick<AppRun, "state" | "actions"> | null): HostRunButtonAction[] {
  if (!run || !isRunActive(run as AppRun)) return [];
  return HOST_RUN_BUTTON_ACTIONS.filter((action) => run.actions.includes(action));
}

export interface RawLogLine {
  seq: number;
  stream: "stdout" | "stderr" | "system";
  text: string;
}

/** Appends new lines (ignoring any at or below the last seq) and keeps the last `max`. */
export function appendTail(current: readonly RawLogLine[], added: readonly RawLogLine[], max: number): RawLogLine[] {
  const last = current.at(-1)?.seq ?? -1;
  const fresh = added.filter((line) => line.seq > last);
  if (fresh.length === 0) return current as RawLogLine[];
  const combined = current.concat(fresh);
  return combined.length > max ? combined.slice(combined.length - max) : combined;
}

/** The text the Copy button puts on the clipboard. */
export function logsText(lines: readonly RawLogLine[]): string {
  return lines.map((line) => line.text).join("\n");
}
