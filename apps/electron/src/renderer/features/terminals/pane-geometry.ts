export type PaneDirection = "left" | "down" | "up" | "right";

export interface PaneRect {
  id: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const TOLERANCE_PX = 1;

const overlap = (startA: number, endA: number, startB: number, endB: number) => Math.min(endA, endB) - Math.max(startA, startB);

function gap(from: PaneRect, to: PaneRect, direction: PaneDirection): number {
  if (direction === "left") return from.left - to.right;
  if (direction === "right") return to.left - from.right;
  if (direction === "up") return from.top - to.bottom;
  return to.top - from.bottom;
}

function shared(from: PaneRect, to: PaneRect, direction: PaneDirection): number {
  return direction === "left" || direction === "right"
    ? overlap(from.top, from.bottom, to.top, to.bottom)
    : overlap(from.left, from.right, to.left, to.right);
}

/** The closest pane in that direction that lies beside `fromId`; the one sharing the longest edge wins a tie. */
export function neighborPane(rects: readonly PaneRect[], fromId: string, direction: PaneDirection): string | null {
  const from = rects.find((rect) => rect.id === fromId);
  if (!from) return null;
  const [nearest] = rects
    .filter((rect) => rect.id !== fromId)
    .map((rect) => ({ id: rect.id, gap: gap(from, rect, direction), shared: shared(from, rect, direction) }))
    .filter((candidate) => candidate.gap >= -TOLERANCE_PX && candidate.shared > TOLERANCE_PX)
    .sort((a, b) => a.gap - b.gap || b.shared - a.shared);
  return nearest?.id ?? null;
}

export const isHorizontal = (direction: PaneDirection): boolean => direction === "left" || direction === "right";

/** +1 toward the right or bottom edge, -1 toward the left or top one. */
export const directionSign = (direction: PaneDirection): 1 | -1 => (direction === "right" || direction === "down" ? 1 : -1);
