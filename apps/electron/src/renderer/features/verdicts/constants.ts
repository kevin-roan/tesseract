import type { BuildProfile, VerdictActionState, VerdictChatStatus, VerdictNotify, VerdictState } from "@tesseract/protocol";
import type { Tone } from "../../theme/colors";
import type { IconName } from "../../theme/icons";
import type { ActionPreset, ChatPickerStatus, NotifyKey } from "./types";

export const VERDICTS_QUERY_KEYS = { list: ["verdicts"] as const };

export const VERDICT_ICON: IconName = "status-done-all";
export const VERDICT_DIALOG_WIDTH = 600;
export const CHAT_PICKER_WIDTH = 640;
export const CHAT_PICKER_STATUSES: readonly ChatPickerStatus[] = ["all", "running", "completed", "errored"];
export const VERDICTS_MAX_WIDTH = 860;
export const VERDICT_FOCUS_CLEAR_MS = 2_400;

export const ACTIVE_VERDICT_STATES: readonly VerdictState[] = ["watching", "acting"];
export const FINISHED_CHAT_STATUSES: readonly VerdictChatStatus[] = ["succeeded", "failed", "cancelled"];

export const DEFAULT_NOTIFY: VerdictNotify = { attention: true, failure: true, eachFinished: false, allFinished: true };
export const NOTIFY_KEYS: readonly NotifyKey[] = ["attention", "failure", "eachFinished", "allFinished"];
export const NOTIFY_ICONS: Record<NotifyKey, IconName> = {
  attention: "notifications",
  failure: "failed",
  eachFinished: "check",
  allFinished: "status-done-all",
};

export const ACTION_PRESETS: readonly ActionPreset[] = ["commit", "push", "pull", "build", "command", "prompt"];
export const PRESET_ICONS: Record<ActionPreset, IconName> = {
  commit: "commit",
  push: "sync-to-host",
  pull: "sync-from-host",
  build: "builds",
  command: "terminal",
  prompt: "agents",
};

export const DEFAULT_BUILD_PROFILE: BuildProfile = "release";
export const FALLBACK_PACKAGE_MANAGER = "bun";

export const CHAT_STATUS_TONES: Record<VerdictChatStatus, Tone> = {
  running: "info",
  attention: "warning",
  succeeded: "success",
  failed: "danger",
  cancelled: "neutral",
};

export const VERDICT_STATE_TONES: Record<VerdictState, Tone> = {
  watching: "info",
  acting: "info",
  done: "success",
  failed: "danger",
  cancelled: "neutral",
};

export const ACTION_STATE_TONES: Record<VerdictActionState, Tone> = {
  pending: "neutral",
  running: "info",
  succeeded: "success",
  failed: "danger",
  skipped: "neutral",
};

export const VERDICT_STATE_ICONS: Record<VerdictState, IconName> = {
  watching: "view-only",
  acting: "play",
  done: "status-done",
  failed: "failed",
  cancelled: "status-canceled",
};
