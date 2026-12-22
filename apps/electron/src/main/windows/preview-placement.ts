import type { Size } from "./capsule-placement";
import { clamp, type Rect } from "./window-state";

export interface PreviewSizing extends Size {
  minWidth: number;
  minHeight: number;
}

/** The largest spot beside, above or below `anchor`, never over it; null when no side has room. */
export function previewRect(anchor: Rect, area: Rect, sizing: PreviewSizing, gap: number): Rect | null {
  const [right, bottom] = [area.x + area.width, area.y + area.height];
  const [anchorRight, anchorBottom] = [anchor.x + anchor.width, anchor.y + anchor.height];
  const full = { width: area.width - 2 * gap, height: area.height - 2 * gap };
  const spots = [
    { side: "left", width: anchor.x - area.x - 2 * gap, height: full.height },
    { side: "right", width: right - anchorRight - 2 * gap, height: full.height },
    { side: "above", width: full.width, height: anchor.y - area.y - 2 * gap },
    { side: "below", width: full.width, height: bottom - anchorBottom - 2 * gap },
  ]
    .map((spot) => ({ side: spot.side, width: Math.floor(Math.min(spot.width, sizing.width)), height: Math.floor(Math.min(spot.height, sizing.height)) }))
    .filter((spot) => spot.width >= sizing.minWidth && spot.height >= sizing.minHeight)
    .sort((a, b) => b.width * b.height - a.width * a.height);
  const [best] = spots;
  if (!best) return null;
  const { side, width, height } = best;
  const centered = {
    x: clamp(anchor.x + (anchor.width - width) / 2, area.x + gap, right - gap - width),
    y: clamp(anchor.y + (anchor.height - height) / 2, area.y + gap, bottom - gap - height),
  };
  const x = side === "left" ? anchor.x - gap - width : side === "right" ? anchorRight + gap : centered.x;
  const y = side === "above" ? anchor.y - gap - height : side === "below" ? anchorBottom + gap : centered.y;
  return { x: Math.round(x), y: Math.round(y), width, height };
}
