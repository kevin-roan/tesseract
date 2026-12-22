import { describe, expect, it } from "vitest";
import { contains, resizeFromCorner, sameRect } from "./capsule-placement";

const AREA = { x: 1920, y: 0, width: 1920, height: 1080 };
const CAPSULE = { width: 148, height: 44 };

describe("resizeFromCorner", () => {
  it("shrinks into the nearest corner and grows back to the same place", () => {
    const windows = [
      { x: 1950, y: 20, width: 440, height: 520 },
      { x: 3300, y: 20, width: 440, height: 520 },
      { x: 1950, y: 500, width: 440, height: 520 },
      { x: 3300, y: 500, width: 440, height: 520 },
      { x: 2661, y: 281, width: 440, height: 520 },
    ];
    for (const window of windows) {
      const capsule = resizeFromCorner(window, CAPSULE, AREA);
      expect(capsule).toMatchObject(CAPSULE);
      expect(resizeFromCorner(capsule, window, AREA)).toEqual(window);
    }
    expect(resizeFromCorner(windows[3]!, CAPSULE, AREA)).toEqual({ x: 3592, y: 976, ...CAPSULE });
  });

  it("keeps the window on the screen when the capsule was dragged to an edge", () => {
    const capsule = { x: 3780, y: -10, ...CAPSULE };
    expect(resizeFromCorner(capsule, { width: 440, height: 520 }, AREA)).toEqual({ x: 3400, y: 0, width: 440, height: 520 });
  });
});

describe("rect helpers", () => {
  it("compares within a pixel and finds the screen under a point", () => {
    expect(sameRect(AREA, { ...AREA, x: 1921 })).toBe(true);
    expect(sameRect(AREA, { ...AREA, x: 1925 })).toBe(false);
    expect(contains(AREA, 1920, 0)).toBe(true);
    expect(contains(AREA, 1919, 0)).toBe(false);
  });
});
