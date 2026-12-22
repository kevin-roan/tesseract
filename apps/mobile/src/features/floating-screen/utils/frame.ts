import type { Frame, FrameBounds } from "@/features/floating-chat/types";

import type { FloatingScreenFrame } from "../types";
import { COMPOSER_ROOM, SCREEN_HEADER_HEIGHT, SCREEN_WINDOW } from "./constants";

const clamp = (value: number, min: number, max: number): number => {
  "worklet";
  return Math.max(min, Math.min(value, max));
};

/** The window for a picture `aspect` wide per unit of height: inside `bounds`, shaped like the picture unless that is very tall or flat. */
export function screenRect(frame: FloatingScreenFrame, aspect: number, bounds: FrameBounds): Frame {
  "worklet";
  const roomX = Math.max(0, bounds.right - bounds.left);
  const roomY = Math.max(0, bounds.bottom - bounds.top);
  const tallest = Math.max(roomY * SCREEN_WINDOW.heightRatio, Math.min(roomY, SCREEN_HEADER_HEIGHT + SCREEN_WINDOW.minPicture));
  const narrowest = Math.min(SCREEN_WINDOW.minWidth, roomX);
  const widest = clamp((tallest - SCREEN_HEADER_HEIGHT) * aspect, narrowest, roomX);
  const width = clamp(frame.width, narrowest, widest);
  const height = Math.min(tallest, SCREEN_HEADER_HEIGHT + Math.max(SCREEN_WINDOW.minPicture, width / aspect));
  return {
    x: clamp(frame.x, bounds.left, bounds.right - width),
    y: clamp(frame.y, bounds.top, bounds.bottom - height),
    width,
    height,
  };
}

/** Top right, below the header of the screen under it, so a chat's composer stays free. */
export function defaultScreenFrame(aspect: number, bounds: FrameBounds): FloatingScreenFrame {
  const side = Math.min(bounds.right - bounds.left, bounds.bottom - bounds.top);
  const wanted = Math.min(side * SCREEN_WINDOW.widthRatio, SCREEN_WINDOW.defaultMaxWidth);
  const { x, y, width } = screenRect({ x: bounds.right, y: bounds.top + SCREEN_WINDOW.topOffset, width: wanted }, aspect, bounds);
  return { x, y, width };
}

/** Moves the window from where it was shown; `width` is the chosen one, which a tall picture may not reach. */
export function moveScreen(shown: Frame, width: number, dx: number, dy: number, aspect: number, bounds: FrameBounds): FloatingScreenFrame {
  "worklet";
  const { x, y } = screenRect({ x: shown.x + dx, y: shown.y + dy, width: shown.width }, aspect, bounds);
  return { x, y, width };
}

/** Sizes the window from its bottom right corner along the picture's diagonal; the corner stops at the edge of `bounds`. */
export function resizeScreen(shown: Frame, dx: number, dy: number, aspect: number, bounds: FrameBounds): FloatingScreenFrame {
  "worklet";
  const grown = shown.width + ((dx * aspect + dy) * aspect) / (aspect * aspect + 1);
  const room = Math.min(bounds.right - shown.x, (bounds.bottom - shown.y - SCREEN_HEADER_HEIGHT) * aspect);
  const { x, y, width } = screenRect({ x: shown.x, y: shown.y, width: Math.min(grown, room) }, aspect, bounds);
  return { x, y, width };
}

/** The lowest edge floating things may reach: the screen's bottom, or a composer's height above an open keyboard. */
export function keyboardLimit(keyboardTop: number, screenHeight: number): number {
  "worklet";
  return keyboardTop - clamp(screenHeight - keyboardTop, 0, COMPOSER_ROOM);
}

/** Moves the window above `limit`, shrinking the picture once it reaches the top. */
export function liftScreen(rect: Frame, bounds: FrameBounds, limit: number): Frame {
  "worklet";
  const bottom = Math.min(bounds.bottom, limit);
  if (rect.y + rect.height <= bottom) return rect;
  const height = clamp(bottom - bounds.top, Math.min(SCREEN_HEADER_HEIGHT, rect.height), rect.height);
  return { ...rect, y: Math.max(bounds.top, bottom - height), height };
}

export const isScreenFrame = (value: unknown): value is FloatingScreenFrame => {
  if (typeof value !== "object" || value === null) return false;
  const { x, y, width } = value as Partial<FloatingScreenFrame>;
  return [x, y, width].every((side) => typeof side === "number" && Number.isFinite(side));
};
