import type { Platform } from "../../shared/runtime";
import type { Point, Rect } from "./types";

const WINDOWS_ABSOLUTE_MAX = 65535;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** A normalised point (0..1) inside `rect`, kept on its last pixel at the far edges. */
export function pointIn(rect: Rect, point: Point): Point {
  return {
    x: Math.round(rect.x + clamp(point.x, 0, 1) * Math.max(0, rect.width - 1)),
    y: Math.round(rect.y + clamp(point.y, 0, 1) * Math.max(0, rect.height - 1)),
  };
}

/**
 * Electron reports displays in DIP. X11 wants physical pixels (Chromium scales the whole X screen by one factor);
 * macOS events use the same points; on Windows the caller passes the rectangle `screen.dipToScreenRect` returned.
 * Wayland (ydotool) keeps the compositor's logical pixels.
 */
export function displayRect(platform: Platform, wayland: boolean, bounds: Rect, scaleFactor: number): Rect {
  if (platform !== "linux" || wayland) return bounds;
  return {
    x: Math.round(bounds.x * scaleFactor),
    y: Math.round(bounds.y * scaleFactor),
    width: Math.round(bounds.width * scaleFactor),
    height: Math.round(bounds.height * scaleFactor),
  };
}

/** SendInput's MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK coordinates: 0..65535 over the whole virtual screen. */
export function windowsAbsolute(virtualScreen: Rect, point: Point): Point {
  const scale = (value: number, origin: number, size: number) =>
    clamp(Math.round(((value - origin) * WINDOWS_ABSOLUTE_MAX) / Math.max(1, size - 1)), 0, WINDOWS_ABSOLUTE_MAX);
  return { x: scale(point.x, virtualScreen.x, virtualScreen.width), y: scale(point.y, virtualScreen.y, virtualScreen.height) };
}
