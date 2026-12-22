import { describe, expect, test } from "bun:test";
import { TOUCH_SCROLL_OPTIONS } from "../../src/ui/lib/config";
import { TouchScroll } from "../../src/ui/lib/touch-scroll";

function setup() {
  const rows: number[] = [];
  const scroll = new TouchScroll(TOUCH_SCROLL_OPTIONS, () => 10, (count) => rows.push(count));
  return { scroll, total: () => rows.reduce((sum, count) => sum + count, 0) };
}

describe("TouchScroll", () => {
  test("a small wobble stays a tap", () => {
    const { scroll, total } = setup();
    scroll.down(100, 0);
    expect(scroll.move(104, 10)).toBe(false);
    expect(scroll.up(20)).toBe(false);
    expect(total()).toBe(0);
  });

  test("dragging down shows older output and keeps partial rows", () => {
    const { scroll, total } = setup();
    scroll.down(100, 0);
    expect(scroll.move(115, 10)).toBe(true);
    expect(total()).toBe(-1);
    scroll.move(120, 20);
    expect(total()).toBe(-2);
  });

  test("a quick swipe flings on and comes to rest", () => {
    const { scroll, total } = setup();
    scroll.down(100, 0);
    scroll.move(140, 16);
    expect(scroll.up(20)).toBe(true);
    const released = total();
    let frames = 0;
    while (scroll.step(16) && frames < 1_000) frames += 1;
    expect(frames).toBeLessThan(1_000);
    expect(total()).toBeLessThan(released);
  });

  test("a finger that rests before lifting, or a new touch, does not fling", () => {
    const { scroll } = setup();
    scroll.down(100, 0);
    scroll.move(140, 16);
    expect(scroll.up(200)).toBe(false);
    scroll.down(100, 300);
    scroll.move(140, 316);
    expect(scroll.up(320)).toBe(true);
    scroll.down(100, 330);
    expect(scroll.step(16)).toBe(false);
  });
});
