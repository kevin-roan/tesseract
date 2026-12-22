import { clamp, type Rect } from "./window-state";

export interface Size {
  width: number;
  height: number;
}

/** Resizes from the corner nearest the screen's edges, so a window shrinks into it and grows back out of it. */
export function resizeFromCorner(from: Rect, size: Size, area: Rect): Rect {
  const right = from.x + from.width / 2 > area.x + area.width / 2;
  const bottom = from.y + from.height / 2 > area.y + area.height / 2;
  const x = right ? from.x + from.width - size.width : from.x;
  const y = bottom ? from.y + from.height - size.height : from.y;
  return {
    x: Math.round(clamp(x, area.x, area.x + area.width - size.width)),
    y: Math.round(clamp(y, area.y, area.y + area.height - size.height)),
    width: Math.round(size.width),
    height: Math.round(size.height),
  };
}

export function sameRect(a: Rect, b: Rect, tolerance = 1): boolean {
  return (["x", "y", "width", "height"] as const).every((side) => Math.abs(a[side] - b[side]) <= tolerance);
}

export function contains(area: Rect, x: number, y: number): boolean {
  return x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height;
}
