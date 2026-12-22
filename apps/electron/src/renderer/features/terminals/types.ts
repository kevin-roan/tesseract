import type { TerminalKind } from "@tesseract/protocol";
import type { Tone } from "../../theme/colors";
import type { IconName } from "../../theme/icons";

export type SessionState = "connecting" | "open" | "reconnecting" | "exited" | "closed" | "unavailable";

export interface LiveSession {
  state: SessionState;
  exitCode: number | null;
  error: string | null;
  title: string | null;
  cols: number;
  rows: number;
  hasSelection: boolean;
}

export interface LaunchRequest {
  kind: TerminalKind;
  projectId: string | null;
}

/** Navigation params of a terminals page: focus a shell (starting one if there is none), or start a new one. */
export interface OpenShellParams {
  openShell: "open" | "new";
}

/** Terminals about to be closed; without a title it is about several. */
export interface CloseTarget {
  ids: readonly string[];
  title: string | null;
}

export type OpenRequest = { type: "attach"; terminalId: string } | ({ type: "launch" } & LaunchRequest);

export interface SessionRowModel {
  id: string;
  icon: IconName;
  title: string;
  subtitle: string;
  status: string;
  tone: Tone;
  running: boolean;
}

export interface BadgeModel {
  label: string;
  tone: Tone;
}

export type BannerAction = "restart" | "reconnect";

export interface BannerModel {
  title: string;
  message: string;
  tone: Tone;
  action: BannerAction | null;
}

export interface Grid {
  cols: number;
  rows: number;
}

export type TerminalCommand =
  | "copy"
  | "paste"
  | "selectAll"
  | "zoomIn"
  | "zoomOut"
  | "zoomReset"
  | "clear"
  | "pageUp"
  | "pageDown"
  | "scrollTop"
  | "scrollBottom"
  | "shiftEnter";

export interface TerminalsEmptyModel {
  title: string;
  message: string | null;
  loading: boolean;
  icon: IconName | null;
  actionLabel: string | null;
  secondaryLabel: string | null;
}

export interface PlaceholderModel {
  title: string;
  message: string;
  primaryLabel: string;
  primaryKind: TerminalKind;
  secondaryLabel: string | null;
  secondaryKind: TerminalKind | null;
}
