import type { UpdateState } from "../../shared/contracts/updates";
import type { Platform } from "../../shared/runtime";
import { UPDATE_LABELS } from "../labels";

export interface UpdateEnvironment {
  packaged: boolean;
  isTest: boolean;
  disabled: boolean;
  platform: Platform;
  appImage: boolean;
  linuxPackage: boolean;
}

export function unsupportedReason(env: UpdateEnvironment): string | null {
  if (!env.packaged || env.isTest) return UPDATE_LABELS.unsupportedDev;
  if (env.disabled) return UPDATE_LABELS.unsupportedDisabled;
  if (env.platform === "linux" && !env.appImage && !env.linuxPackage) return UPDATE_LABELS.unsupportedPackage;
  return null;
}

export type UpdaterEvent =
  | { type: "checking" }
  | { type: "available"; version: string; notes: string | null }
  | { type: "not-available"; at: string }
  | { type: "progress"; received: number; total: number | null; bytesPerSecond: number | null }
  | { type: "downloaded"; version: string }
  | { type: "error"; message: string };

export function versionOf(state: UpdateState): string | null {
  return "version" in state ? state.version : null;
}

export function reduceUpdate(state: UpdateState, event: UpdaterEvent): UpdateState {
  switch (event.type) {
    case "checking":
      return state.kind === "downloading" || state.kind === "ready" ? state : { kind: "checking" };
    case "available":
      return state.kind === "downloading" || state.kind === "ready" ? state : { kind: "available", version: event.version, notes: event.notes };
    case "not-available":
      return { kind: "up-to-date", checkedAt: event.at };
    case "progress": {
      const version = versionOf(state);
      if (!version || state.kind === "ready") return state;
      return {
        kind: "downloading",
        version,
        progress: { received: event.received, total: event.total, bytesPerSecond: event.bytesPerSecond },
      };
    }
    case "downloaded":
      return { kind: "ready", version: event.version };
    case "error":
      return state.kind === "ready" ? state : { kind: "error", message: event.message };
  }
}

const NO_RELEASE_CODES: readonly unknown[] = ["ERR_UPDATER_CHANNEL_FILE_NOT_FOUND", "ERR_UPDATER_LATEST_VERSION_NOT_FOUND"];

/** One line for the user: electron-updater puts the response headers and a stack trace in its messages (the log has them). */
export function updateErrorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const { code, statusCode } = error as { code?: unknown; statusCode?: unknown };
    if (NO_RELEASE_CODES.includes(code)) return UPDATE_LABELS.noRelease;
    if (typeof statusCode === "number") return UPDATE_LABELS.serverError(statusCode);
  }
  const text = error instanceof Error ? error.message : String(error);
  return text.split("\n", 1)[0]?.trim() ?? "";
}

export function releaseNotes(value: unknown): string | null {
  if (typeof value === "string") return value || null;
  if (!Array.isArray(value)) return null;
  const notes = value
    .map((entry) => (typeof entry === "object" && entry !== null && typeof (entry as { note?: unknown }).note === "string" ? (entry as { note: string }).note : ""))
    .filter(Boolean);
  return notes.length ? notes.join("\n\n") : null;
}
