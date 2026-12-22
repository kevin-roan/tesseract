import {
  DESKTOP_POINTER_MODES,
  DESKTOP_VIEW_STATES as VIEW_STATES,
  PAGE_MESSAGES,
  type DesktopPageState,
  type DesktopPointerMode,
  type DesktopViewState,
} from "@tesseract/protocol";

import type { PageConnection } from "@/features/sandbox/types";
import { pageTone, stateLabel } from "@/features/sandbox/utils/states";

import type { DesktopAccess, DesktopBadge, NetworkQuality } from "../types";
import { DESKTOP_VIEW_COPY, DESKTOP_VIEW_STATES } from "./content";

const isViewState = (value: unknown): value is DesktopViewState => (VIEW_STATES as readonly unknown[]).includes(value);

const numberOr = (value: unknown, fallback: number | null): number | null => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const stringOr = (value: unknown): string | null => (typeof value === "string" ? value : null);

function parseStats(raw: unknown): DesktopPageState["stats"] {
  if (typeof raw !== "object" || raw === null) return null;
  const stats = raw as Record<string, unknown>;
  return { fps: numberOr(stats.fps, 0) ?? 0, kbps: numberOr(stats.kbps, 0) ?? 0, rttMs: numberOr(stats.rttMs, null), dropped: numberOr(stats.dropped, 0) ?? 0 };
}

/** The `desktop-state` payload the `/ui/desktop` page posts (a JSON string from the WebView, an object from an iframe). */
export function parseDesktopState(raw: unknown): DesktopPageState | null {
  let record: unknown = raw;
  if (typeof raw === "string") {
    try {
      record = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (typeof record !== "object" || record === null) return null;
  const message = record as Record<string, unknown>;
  if (message.type !== PAGE_MESSAGES.desktopState || typeof message.state !== "string") return null;
  return {
    state: message.state,
    control: message.control === true,
    controlPending: message.controlPending === true,
    input: message.input !== false,
    inputReason: stringOr(message.inputReason),
    message: stringOr(message.message),
    sourceName: stringOr(message.sourceName),
    deviceName: stringOr(message.deviceName),
    width: numberOr(message.width, null),
    height: numberOr(message.height, null),
    stats: parseStats(message.stats),
  };
}

/** The header badge: the page's own state once it reports one, else the WebView's load state. */
export function desktopBadge(state: DesktopPageState | null, connection: PageConnection): DesktopBadge {
  if (state && isViewState(state.state)) return DESKTOP_VIEW_STATES[state.state];
  return { label: stateLabel(connection), tone: pageTone(connection) };
}

/** States the viewer can't recover from by itself; the user picks another source or reconnects. */
export const isFinalViewState = (state: string | undefined): boolean =>
  state === "denied" || state === "ended" || state === "error" || state === "source-gone";

/** Below this the picture is (nearly) still, so few frames say nothing about the network. */
const MOVING_KBPS = 200;
const FPS_GOOD = 15;
const FPS_FAIR = 6;
const DROPPED_GOOD = 0.1;
const DROPPED_FAIR = 0.3;

const RANK: Record<NetworkQuality, number> = { good: 0, fair: 1, poor: 2 };
const worst = (a: NetworkQuality, b: NetworkQuality): NetworkQuality => (RANK[a] >= RANK[b] ? a : b);

/** Rough link quality from the page's once-a-second stats: frame rate and share of dropped frames while the picture moves. */
export function networkQuality(stats: DesktopPageState["stats"]): NetworkQuality | null {
  if (!stats) return null;
  if (stats.kbps < MOVING_KBPS) return "good";
  const lost = stats.dropped / Math.max(1, stats.fps + stats.dropped);
  return worst(
    stats.fps >= FPS_GOOD ? "good" : stats.fps >= FPS_FAIR ? "fair" : "poor",
    lost <= DROPPED_GOOD ? "good" : lost <= DROPPED_FAIR ? "fair" : "poor",
  );
}

export const QUALITY_TONES = { good: "success", fair: "warning", poor: "danger" } as const;

export function statsLine(stats: DesktopPageState["stats"]): string | null {
  if (!stats) return null;
  const parts = [`${Math.round(stats.fps)} fps`, stats.kbps >= 1000 ? `${(stats.kbps / 1000).toFixed(1)} Mb/s` : `${Math.round(stats.kbps)} kb/s`];
  if (stats.rttMs !== null) parts.push(`${Math.round(stats.rttMs)} ms`);
  return parts.join(" · ");
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

export function nextPointerMode(mode: DesktopPointerMode): DesktopPointerMode {
  return DESKTOP_POINTER_MODES[(DESKTOP_POINTER_MODES.indexOf(mode) + 1) % DESKTOP_POINTER_MODES.length];
}

export type ControlToggle = { value: DesktopAccess; pending: boolean; canControl: boolean; note: string | null };

/** The View/Control toggle. A pending request shows as Control; picking View cancels it. */
export function controlToggle(state: DesktopPageState | null): ControlToggle {
  if (state?.state !== "streaming") return { value: "view", pending: false, canControl: false, note: null };
  if (!state.input) return { value: "view", pending: false, canControl: false, note: state.inputReason ?? DESKTOP_VIEW_COPY.noInput };
  const pending = state.controlPending && !state.control;
  return { value: state.control || pending ? "control" : "view", pending, canControl: true, note: pending ? DESKTOP_VIEW_COPY.pending : null };
}
