import { COMPOSER_ROOM, SCREEN_HEADER_HEIGHT, SCREEN_WINDOW } from "@/features/floating-screen/utils/constants";
import { defaultScreenFrame, isScreenFrame, keyboardLimit, liftScreen, moveScreen, resizeScreen, screenRect } from "@/features/floating-screen/utils/frame";

const PHONE = { left: 8, top: 60, right: 382, bottom: 800 };
const LANDSCAPE = { left: 55, top: 8, right: 790, bottom: 360 };
const TABLET = { left: 8, top: 32, right: 1016, bottom: 1330 };
const WIDE = 1.6;
const TALL = 9 / 19.5;

describe("floating screen frame", () => {
  it("starts top right, below a header and about 60% of a phone wide", () => {
    const frame = defaultScreenFrame(WIDE, PHONE);
    const rect = screenRect(frame, WIDE, PHONE);
    expect(rect.x + rect.width).toBe(PHONE.right);
    expect(rect.y).toBe(PHONE.top + SCREEN_WINDOW.topOffset);
    expect(rect.width / 390).toBeCloseTo(0.6, 1);
    expect(rect.height).toBeCloseTo(SCREEN_HEADER_HEIGHT + rect.width / WIDE);
    expect(defaultScreenFrame(WIDE, TABLET).width).toBe(SCREEN_WINDOW.defaultMaxWidth);
  });

  it.each([PHONE, LANDSCAPE, TABLET])("stays inside the screen in any shape", (bounds) => {
    for (const aspect of [TALL, 1, WIDE, 32 / 9]) {
      for (const frame of [
        { x: -500, y: -500, width: 10 },
        { x: 5000, y: 5000, width: 5000 },
      ]) {
        const rect = screenRect(frame, aspect, bounds);
        expect(rect.width).toBeGreaterThanOrEqual(SCREEN_WINDOW.minWidth);
        expect(rect.height).toBeGreaterThanOrEqual(SCREEN_HEADER_HEIGHT + SCREEN_WINDOW.minPicture);
        expect(rect.x).toBeGreaterThanOrEqual(bounds.left);
        expect(rect.y).toBeGreaterThanOrEqual(bounds.top);
        expect(rect.x + rect.width).toBeLessThanOrEqual(bounds.right + 0.001);
        expect(rect.y + rect.height).toBeLessThanOrEqual(bounds.bottom + 0.001);
      }
    }
  });

  it("caps tall windows and leaves room for the note in flat ones", () => {
    const frame = { x: 8, y: 60, width: 300 };
    expect(screenRect({ ...frame, width: SCREEN_WINDOW.minWidth }, 0.2, PHONE).height).toBeCloseTo(740 * SCREEN_WINDOW.heightRatio);
    expect(screenRect(frame, 10, PHONE).height).toBe(SCREEN_HEADER_HEIGHT + SCREEN_WINDOW.minPicture);
  });

  it("keeps the chosen width while a tall picture can't reach it", () => {
    const shown = screenRect({ x: 20, y: 100, width: 370 }, TALL, PHONE);
    expect(shown.width).toBeLessThan(370);
    expect(moveScreen(shown, 370, 10, 20, TALL, PHONE)).toEqual({ x: 30, y: 120, width: 370 });
  });

  it("resizes in the picture's shape from a still corner", () => {
    const shown = screenRect({ x: 20, y: 100, width: 240 }, WIDE, PHONE);
    const next = resizeScreen(shown, 32, 20, WIDE, PHONE);
    expect(next.width).toBeCloseTo(272);
    expect(next).toMatchObject({ x: 20, y: 100 });
    expect(resizeScreen(shown, 5000, 5000, WIDE, PHONE)).toEqual({ x: 20, y: 100, width: PHONE.right - 20 });
    expect(resizeScreen(shown, -5000, -5000, WIDE, PHONE)).toEqual({ x: 20, y: 100, width: SCREEN_WINDOW.minWidth });

    const low = screenRect({ x: 20, y: 560, width: 240 }, WIDE, PHONE);
    const grown = resizeScreen(low, 5000, 5000, WIDE, PHONE);
    expect(grown.y).toBeCloseTo(560);
    expect(screenRect(grown, WIDE, PHONE).height).toBeCloseTo(PHONE.bottom - 560);
  });

  it("leaves a composer's room above the keyboard only while it is up", () => {
    expect(keyboardLimit(844, 844)).toBe(844);
    expect(keyboardLimit(824, 844)).toBe(804);
    expect(keyboardLimit(500, 844)).toBe(500 - COMPOSER_ROOM);
  });

  it("lifts a covered window and shrinks it only at the top", () => {
    const rect = { x: 20, y: 400, width: 240, height: 194 };
    expect(liftScreen(rect, PHONE, 844)).toBe(rect);
    expect(liftScreen(rect, PHONE, 600)).toBe(rect);
    expect(liftScreen(rect, PHONE, 380)).toEqual({ ...rect, y: 186 });
    expect(liftScreen(rect, PHONE, 200)).toEqual({ ...rect, y: 60, height: 140 });
    expect(liftScreen(rect, PHONE, 20)).toEqual({ ...rect, y: 60, height: SCREEN_HEADER_HEIGHT });
  });

  it("recognizes saved frames", () => {
    expect(isScreenFrame({ x: 1, y: 2, width: 3 })).toBe(true);
    expect(isScreenFrame({ x: 1, y: Number.NaN, width: 3 })).toBe(false);
    expect(isScreenFrame(null)).toBe(false);
  });
});
