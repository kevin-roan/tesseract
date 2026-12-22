import { DESKTOP_LIMITS, DesktopSourceSchema, type DesktopSource } from "@tesseract/protocol";
import type { InputTarget, Rect } from "../remote-input";
import { PORTAL_SOURCE_ID } from "./constants";
import { REMOTE_DESKTOP_LABELS } from "./labels";

export interface CapturedSource {
  id: string;
  name: string;
  displayId: string;
  thumbnail: Uint8Array | null;
}

export interface CapturedDisplay {
  id: string;
  label: string;
  primary: boolean;
  /** Input space of the platform (`displayRect`). */
  rect: Rect;
  /** Physical pixels. */
  width: number;
  height: number;
}

export interface SourceEntry {
  source: DesktopSource;
  target: InputTarget;
  thumbnail: Uint8Array | null;
}

export function displayServer(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): "x11" | "wayland" | null {
  if (platform !== "linux") return null;
  return env.XDG_SESSION_TYPE === "wayland" || (env.XDG_SESSION_TYPE !== "x11" && env.WAYLAND_DISPLAY) ? "wayland" : "x11";
}

export function nativeWindowId(sourceId: string): string | null {
  return /^window:(\d+):\d+$/.exec(sourceId)?.[1] ?? null;
}

function name(value: string, fallback: string): string {
  return (value.trim() || fallback).slice(0, DESKTOP_LIMITS.maxSourceNameLength);
}

function usableThumbnail(thumbnail: Uint8Array | null): Uint8Array | null {
  return thumbnail && thumbnail.length > 0 && thumbnail.length <= DESKTOP_LIMITS.maxThumbnailBytes ? thumbnail : null;
}

/** Screens first (the primary one leading), then titled windows, up to the protocol's limit. */
export function mapSources(captured: readonly CapturedSource[], displays: readonly CapturedDisplay[], hidden: ReadonlySet<string> = new Set()): SourceEntry[] {
  const screens = captured.filter((entry) => entry.id.startsWith("screen:"));
  const entries = captured.flatMap((entry): SourceEntry[] => {
    if (hidden.has(entry.id)) return [];
    const thumbnail = usableThumbnail(entry.thumbnail);
    const base = { id: entry.id, appName: null, thumbnail: thumbnail !== null };
    const windowId = nativeWindowId(entry.id);
    if (windowId !== null) {
      if (!entry.name.trim()) return [];
      const source: DesktopSource = { ...base, kind: "window", name: name(entry.name, entry.id), width: null, height: null, primary: false };
      return [{ source, target: { kind: "window", nativeId: windowId }, thumbnail }];
    }
    const index = screens.indexOf(entry);
    if (index === -1) return [];
    const display = displays.find((candidate) => candidate.id === entry.displayId) ?? (displays.length === screens.length ? displays[index] : undefined);
    if (!display) return [];
    const source: DesktopSource = {
      ...base,
      kind: "screen",
      name: name(display.label, REMOTE_DESKTOP_LABELS.screen(index + 1)),
      width: Math.round(display.width),
      height: Math.round(display.height),
      primary: display.primary,
    };
    return [{ source, target: { kind: "screen", rect: display.rect }, thumbnail }];
  });
  const rank = ({ source }: SourceEntry) => (source.kind === "window" ? 2 : source.primary ? 0 : 1);
  return entries
    .filter((entry) => DesktopSourceSchema.safeParse(entry.source).success)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, DESKTOP_LIMITS.maxSources);
}

function primaryDisplay(displays: readonly CapturedDisplay[]): CapturedDisplay | undefined {
  return displays.find((display) => display.primary) ?? displays[0];
}

/** Wayland: listing sources opens the portal's picker, so one placeholder is published and the picker opens on view. */
export function portalSource(displays: readonly CapturedDisplay[]): SourceEntry[] {
  const display = primaryDisplay(displays);
  if (!display) return [];
  const source: DesktopSource = {
    id: PORTAL_SOURCE_ID,
    kind: "screen",
    name: REMOTE_DESKTOP_LABELS.portalSource,
    appName: null,
    width: Math.round(display.width),
    height: Math.round(display.height),
    primary: true,
    thumbnail: false,
  };
  return [{ source, target: { kind: "screen", rect: display.rect }, thumbnail: null }];
}

/** The portal does not say which screen was picked; a screen of the captured size is the best guess. */
export function portalTarget(displays: readonly CapturedDisplay[], captured: { width: number; height: number }): InputTarget | null {
  const display = displays.find((entry) => Math.round(entry.width) === captured.width && Math.round(entry.height) === captured.height) ?? primaryDisplay(displays);
  return display ? { kind: "screen", rect: display.rect } : null;
}
