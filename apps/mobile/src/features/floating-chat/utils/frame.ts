import type { Frame, FrameBounds } from "../types";
import { WINDOW_SIZE } from "./constants";

const clamp = (value: number, min: number, max: number): number => {
  "worklet";
  return Math.max(min, Math.min(value, max));
};

/** Keeps the window's size within reason and all of it inside `bounds`. */
export function fitFrame(frame: Frame, bounds: FrameBounds): Frame {
  "worklet";
  const roomX = Math.max(0, bounds.right - bounds.left);
  const roomY = Math.max(0, bounds.bottom - bounds.top);
  const width = clamp(frame.width, Math.min(WINDOW_SIZE.minWidth, roomX), roomX);
  const height = clamp(frame.height, Math.min(WINDOW_SIZE.minHeight, roomY), roomY);
  return {
    x: clamp(frame.x, bounds.left, bounds.right - width),
    y: clamp(frame.y, bounds.top, bounds.bottom - height),
    width,
    height,
  };
}

export function defaultFrame(bounds: FrameBounds): Frame {
  return fitFrame({ x: bounds.right - WINDOW_SIZE.width, y: bounds.bottom - WINDOW_SIZE.height, width: WINDOW_SIZE.width, height: WINDOW_SIZE.height }, bounds);
}

/** Grows or shrinks the window from its bottom right corner, which stops at the edge of `bounds`. */
export function resizeFrame(frame: Frame, dx: number, dy: number, bounds: FrameBounds): Frame {
  "worklet";
  return fitFrame({ ...frame, width: Math.min(frame.width + dx, bounds.right - frame.x), height: Math.min(frame.height + dy, bounds.bottom - frame.y) }, bounds);
}

/** Moves the window above a keyboard covering the screen from `keyboardTop`, shrinking it once it reaches the top. */
export function liftFrame(frame: Frame, bounds: FrameBounds, keyboardTop: number): Frame {
  "worklet";
  const bottom = Math.min(bounds.bottom, keyboardTop);
  if (frame.y + frame.height <= bottom) return frame;
  const height = Math.max(0, Math.min(frame.height, bottom - bounds.top));
  return { ...frame, y: bottom - height, height };
}

export const isFrame = (value: unknown): value is Frame => {
  if (typeof value !== "object" || value === null) return false;
  const { x, y, width, height } = value as Partial<Frame>;
  return [x, y, width, height].every((side) => typeof side === "number" && Number.isFinite(side));
};
