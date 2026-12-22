import { describe, expect, it } from "vitest";
import { previewRect } from "./preview-placement";

const AREA = { x: 1920, y: 0, width: 1920, height: 1028 };
const SIZING = { width: 860, height: 900, minWidth: 340, minHeight: 320 };
const GAP = 12;
const at = (x: number, y: number) => ({ x, y, width: 452, height: 542 });

describe("previewRect", () => {
  it("opens on the side with more room, level with the chat", () => {
    expect(previewRect(at(3236, 241), AREA, SIZING, GAP)).toEqual({ x: 2364, y: 62, width: 860, height: 900 });
    expect(previewRect(at(1940, 20), AREA, SIZING, GAP)).toEqual({ x: 2404, y: 12, width: 860, height: 900 });
  });

  it("shrinks to the room there is and never covers the chat", () => {
    const anchor = at(2654, 243);
    const rect = previewRect(anchor, AREA, SIZING, GAP)!;
    expect(rect.width).toBe(710);
    expect(rect.x + rect.width <= anchor.x || rect.x >= anchor.x + anchor.width).toBe(true);
    expect(rect.x).toBeGreaterThanOrEqual(AREA.x);
  });

  it("goes above or below on a narrow screen, and nowhere without room", () => {
    const portrait = { x: 0, y: 0, width: 700, height: 1400 };
    expect(previewRect(at(124, 830), portrait, SIZING, GAP)).toEqual({ x: 12, y: 12, width: 676, height: 806 });
    expect(previewRect(at(100, 50), { x: 0, y: 0, width: 700, height: 640 }, SIZING, GAP)).toBeNull();
  });
});
