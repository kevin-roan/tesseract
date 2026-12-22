import { clamp, type Point, type Rect } from "./gestures";

/** The page's own zoom and pan of the letterboxed frame: `zoom` about the frame's centre, then `x`/`y` client px. */
export type ViewTransform = { zoom: number; x: number; y: number };

export const IDENTITY_VIEW: ViewTransform = { zoom: 1, x: 0, y: 0 };

export function isIdentityView(view: ViewTransform): boolean {
  return view.zoom === 1 && view.x === 0 && view.y === 0;
}

/** Where the frame is drawn: `base` (the letterboxed rect at zoom 1) scaled about its centre and moved by the pan. */
export function contentRect(base: Rect, view: ViewTransform): Rect {
  const width = base.width * view.zoom;
  const height = base.height * view.zoom;
  return {
    left: base.left + base.width / 2 + view.x - width / 2,
    top: base.top + base.height / 2 + view.y - height / 2,
    width,
    height,
  };
}

/** A content smaller than the viewport stays centred; a larger one always covers it (no empty space at an edge). */
function clampAxis(offset: number, baseStart: number, baseSize: number, size: number, viewportStart: number, viewportSize: number): number {
  const center = baseStart + baseSize / 2;
  if (size <= viewportSize) return viewportStart + viewportSize / 2 - center;
  const min = viewportStart + viewportSize - size / 2 - center;
  const max = viewportStart + size / 2 - center;
  return clamp(offset, min, max);
}

export function clampView(view: ViewTransform, base: Rect, viewport: Rect, maxZoom: number): ViewTransform {
  const zoom = clamp(view.zoom, 1, maxZoom);
  if (zoom === 1) return IDENTITY_VIEW;
  return {
    zoom,
    x: clampAxis(view.x, base.left, base.width, base.width * zoom, viewport.left, viewport.width),
    y: clampAxis(view.y, base.top, base.height, base.height * zoom, viewport.top, viewport.height),
  };
}

/** Zooms by `factor` keeping the content under `focal` (client px) where it is, then pans by `pan`. */
export function zoomView(view: ViewTransform, factor: number, focal: Point, pan: Point, base: Rect, viewport: Rect, maxZoom: number): ViewTransform {
  const rect = contentRect(base, view);
  if (rect.width <= 0 || rect.height <= 0) return view;
  const zoom = clamp(view.zoom * factor, 1, maxZoom);
  const u = (focal.x - rect.left) / rect.width;
  const v = (focal.y - rect.top) / rect.height;
  const width = base.width * zoom;
  const height = base.height * zoom;
  const left = focal.x + pan.x - u * width;
  const top = focal.y + pan.y - v * height;
  return clampView(
    { zoom, x: left + width / 2 - base.left - base.width / 2, y: top + height / 2 - base.top - base.height / 2 },
    base,
    viewport,
    maxZoom,
  );
}

export function panView(view: ViewTransform, dx: number, dy: number, base: Rect, viewport: Rect, maxZoom: number): ViewTransform {
  return clampView({ ...view, x: view.x + dx, y: view.y + dy }, base, viewport, maxZoom);
}

/**
 * Client px → normalised source position (0..1) in the drawn content. Points in the letterbox bars (outside the
 * content) give null unless `clampToEdge`, which pins them to the nearest edge (a drag that leaves the frame).
 */
export function toSource(point: Point, rect: Rect, clampToEdge = false): Point | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const x = (point.x - rect.left) / rect.width;
  const y = (point.y - rect.top) / rect.height;
  const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
  if (!inside && !clampToEdge) return null;
  return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
}

export function fromSource(point: Point, rect: Rect): Point {
  return { x: rect.left + point.x * rect.width, y: rect.top + point.y * rect.height };
}

/** The pan that brings `point` (client px) back inside `viewport` shrunk by `margin`; zero when it is inside. */
export function followPan(point: Point, viewport: Rect, margin: number): Point {
  const axis = (value: number, start: number, size: number) => {
    const low = start + Math.min(margin, size / 2);
    const high = start + size - Math.min(margin, size / 2);
    return value < low ? low - value : value > high ? high - value : 0;
  };
  return { x: axis(point.x, viewport.left, viewport.width), y: axis(point.y, viewport.top, viewport.height) };
}
