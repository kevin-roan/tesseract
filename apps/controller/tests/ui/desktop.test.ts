import { describe, expect, test } from "bun:test";
import { DesktopInputEventSchema, type DesktopInputEvent } from "@tesseract/protocol";
import { DESKTOP_GESTURE_OPTIONS } from "../../src/ui/lib/config";
import { DesktopGestures, type DesktopGesture, type DesktopGestureMode } from "../../src/ui/lib/desktop-gestures";
import { LatestPerFrame, parseDesktopCommand, StreamStats, WheelAccumulator } from "../../src/ui/lib/desktop-input";
import { chunkText, keyEventInput, textFieldInput, type KeyLike } from "../../src/ui/lib/desktop-keys";
import { clampView, contentRect, followPan, fromSource, IDENTITY_VIEW, panView, toSource, zoomView } from "../../src/ui/lib/desktop-view";

const VIEWPORT = { left: 0, top: 50, width: 400, height: 800 };
/** A 16:9 frame letterboxed into the viewport. */
const BASE = { left: 0, top: 337.5, width: 400, height: 225 };
const NO_PAN = { x: 0, y: 0 };

describe("desktop view", () => {
  test("maps the letterboxed frame to 0..1 and ignores the bars", () => {
    const rect = contentRect(BASE, IDENTITY_VIEW);
    expect(rect).toEqual(BASE);
    expect(toSource({ x: 200, y: 450 }, rect)).toEqual({ x: 0.5, y: 0.5 });
    expect(toSource({ x: 200, y: 337 }, rect)).toBeNull();
    expect(toSource({ x: 200, y: 700 }, rect)).toBeNull();
    expect(toSource({ x: 200, y: 700 }, rect, true)).toEqual({ x: 0.5, y: 1 });
  });

  test("zooming keeps the point under the fingers", () => {
    const focal = { x: 200, y: 440 };
    const before = toSource(focal, BASE);
    const view = zoomView(IDENTITY_VIEW, 6, focal, NO_PAN, BASE, VIEWPORT, 8);
    const after = toSource(focal, contentRect(BASE, view));
    expect(view.zoom).toBe(6);
    expect(after?.x).toBeCloseTo(before?.x ?? -1);
    expect(after?.y).toBeCloseTo(before?.y ?? -1);
  });

  test("source and client positions round-trip while zoomed and panned", () => {
    const view = panView(zoomView(IDENTITY_VIEW, 5, { x: 100, y: 400 }, NO_PAN, BASE, VIEWPORT, 8), -60, 25, BASE, VIEWPORT, 8);
    const rect = contentRect(BASE, view);
    const point = toSource(fromSource({ x: 0.3, y: 0.6 }, rect), rect);
    expect(point?.x).toBeCloseTo(0.3);
    expect(point?.y).toBeCloseTo(0.6);
  });

  test("panning stops at the frame's edges and centres an axis that fits", () => {
    const zoomed = { zoom: 2, x: 0, y: 0 };
    const rect = contentRect(BASE, panView(zoomed, 5_000, 5_000, BASE, VIEWPORT, 8));
    expect(rect.left).toBe(VIEWPORT.left);
    expect(rect.top + rect.height / 2).toBe(VIEWPORT.top + VIEWPORT.height / 2);
  });

  test("zoom stays between 1 and the limit, and 1 resets the pan", () => {
    expect(clampView({ zoom: 0.4, x: 30, y: 30 }, BASE, VIEWPORT, 8)).toEqual(IDENTITY_VIEW);
    expect(clampView({ zoom: 50, x: 0, y: 0 }, BASE, VIEWPORT, 8).zoom).toBe(8);
  });

  test("followPan brings the cursor back into view", () => {
    expect(followPan({ x: 200, y: 400 }, VIEWPORT, 20)).toEqual({ x: 0, y: 0 });
    expect(followPan({ x: 395, y: 40 }, VIEWPORT, 20)).toEqual({ x: -15, y: 30 });
  });
});

function recognizer(mode: DesktopGestureMode) {
  const emitted: DesktopGesture[] = [];
  let hold: (() => void) | null = null;
  const gestures = new DesktopGestures(mode, DESKTOP_GESTURE_OPTIONS, (gesture) => emitted.push(gesture), (run) => {
    hold = run;
    return () => {
      hold = null;
    };
  });
  const tap = (x: number, y: number, at: number) => {
    gestures.down(1, { x, y }, at);
    gestures.up(1, at + 60);
  };
  return { gestures, emitted, tap, kinds: () => emitted.map((gesture) => gesture.kind), hold: () => hold?.() };
}

describe("desktop gestures", () => {
  test("touch: quick taps count up on the first tap's point", () => {
    const { emitted, tap } = recognizer("touch");
    tap(100, 100, 0);
    tap(104, 103, 200);
    tap(300, 300, 400);
    expect(emitted).toEqual([
      { kind: "click", point: { x: 100, y: 100 }, button: "left", count: 1 },
      { kind: "click", point: { x: 100, y: 100 }, button: "left", count: 2 },
      { kind: "click", point: { x: 300, y: 300 }, button: "left", count: 1 },
    ]);
  });

  test("touch: a still hold is a long press and nothing more", () => {
    const { gestures, emitted, hold } = recognizer("touch");
    gestures.down(1, { x: 10, y: 10 }, 0);
    gestures.move(1, { x: 14, y: 12 }, 100);
    hold();
    gestures.move(1, { x: 90, y: 90 }, 600);
    gestures.up(1, 700);
    expect(emitted).toEqual([{ kind: "long-press", point: { x: 10, y: 10 } }]);
  });

  test("touch: a drag starts where the finger went down and ignores a second finger", () => {
    const { gestures, emitted, hold } = recognizer("touch");
    gestures.down(1, { x: 10, y: 10 }, 0);
    gestures.move(1, { x: 40, y: 10 }, 130);
    hold();
    gestures.down(2, { x: 200, y: 200 }, 140);
    gestures.move(2, { x: 300, y: 300 }, 150);
    gestures.up(1, 160);
    gestures.up(2, 170);
    expect(emitted).toEqual([
      { kind: "drag", phase: "start", point: { x: 10, y: 10 } },
      { kind: "drag", phase: "move", point: { x: 40, y: 10 } },
      { kind: "drag", phase: "end", point: { x: 40, y: 10 } },
    ]);
  });

  test("cancel releases a held drag", () => {
    const { gestures, emitted } = recognizer("touch");
    gestures.down(1, { x: 10, y: 10 }, 0);
    gestures.move(1, { x: 40, y: 10 }, 130);
    gestures.cancel();
    expect(emitted.at(-1)).toEqual({ kind: "drag", phase: "end", point: { x: 40, y: 10 } });
  });

  test("two fingers moving together scroll, and stay a scroll when they later spread", () => {
    const { gestures, emitted, kinds } = recognizer("touch");
    gestures.down(1, { x: 100, y: 300 }, 0);
    gestures.down(2, { x: 200, y: 300 }, 10);
    for (let y = 295; y >= 250; y -= 5) {
      gestures.move(1, { x: 100, y }, 20);
      gestures.move(2, { x: 200, y }, 20);
    }
    gestures.move(2, { x: 300, y: 250 }, 30);
    expect(new Set(kinds())).toEqual(new Set(["scroll"]));
    const total = emitted.reduce((sum, gesture) => sum + (gesture.kind === "scroll" ? gesture.dy : 0), 0);
    expect(total).toBe(-50);
  });

  test("touch: a quick flick is still a whole drag", () => {
    const { gestures, emitted } = recognizer("touch");
    gestures.down(1, { x: 10, y: 10 }, 0);
    gestures.move(1, { x: 40, y: 10 }, 20);
    expect(emitted).toEqual([]);
    gestures.up(1, 60);
    expect(emitted).toEqual([
      { kind: "drag", phase: "start", point: { x: 10, y: 10 } },
      { kind: "drag", phase: "move", point: { x: 40, y: 10 } },
      { kind: "drag", phase: "end", point: { x: 40, y: 10 } },
    ]);
  });

  test("touch: a second finger landing after the first already moved scrolls, without a drag", () => {
    const { gestures, kinds } = recognizer("touch");
    gestures.down(1, { x: 100, y: 300 }, 0);
    gestures.move(1, { x: 100, y: 280 }, 40);
    gestures.down(2, { x: 200, y: 280 }, 60);
    for (let y = 270; y >= 200; y -= 10) {
      gestures.move(1, { x: 100, y }, 80);
      gestures.move(2, { x: 200, y }, 80);
    }
    expect(new Set(kinds())).toEqual(new Set(["scroll"]));
  });

  test("a fast swipe with one finger above the other scrolls instead of zooming", () => {
    const { gestures, kinds } = recognizer("touch");
    gestures.down(1, { x: 150, y: 300 }, 0);
    gestures.down(2, { x: 170, y: 380 }, 10);
    for (const dy of [40, 80, 120]) {
      gestures.move(1, { x: 150, y: 300 - dy }, 26);
      gestures.move(2, { x: 170, y: 380 - dy }, 26);
    }
    expect(new Set(kinds())).toEqual(new Set(["scroll"]));
  });

  test("trackpad: two fingers scroll at the cursor even when the late one first jitters the other way", () => {
    const { gestures, emitted, kinds } = recognizer("trackpad");
    gestures.down(1, { x: 150, y: 300 }, 0);
    gestures.down(2, { x: 170, y: 380 }, 10);
    gestures.move(2, { x: 170, y: 381 }, 16);
    for (const dy of [30, 60, 90]) {
      gestures.move(1, { x: 150, y: 300 - dy }, 26);
      gestures.move(2, { x: 170, y: 380 - dy }, 26);
    }
    expect(new Set(kinds())).toEqual(new Set(["scroll"]));
    expect(emitted.every((gesture) => gesture.kind === "scroll" && gesture.point === null)).toBe(true);
  });

  test("a pinch with a still thumb zooms", () => {
    const { gestures, kinds } = recognizer("touch");
    gestures.down(1, { x: 100, y: 400 }, 0);
    gestures.down(2, { x: 150, y: 350 }, 10);
    for (let step = 10; step <= 90; step += 10) gestures.move(2, { x: 150 + step, y: 350 - step }, 20 + step);
    expect(new Set(kinds())).toEqual(new Set(["zoom"]));
  });

  test("two fingers spreading zoom, and stay a zoom when they later move together", () => {
    const { gestures, emitted, kinds } = recognizer("touch");
    gestures.down(1, { x: 150, y: 300 }, 0);
    gestures.down(2, { x: 250, y: 300 }, 10);
    for (let step = 5; step <= 50; step += 5) {
      gestures.move(1, { x: 150 - step, y: 300 }, 20);
      gestures.move(2, { x: 250 + step, y: 300 }, 20);
    }
    gestures.move(1, { x: 100, y: 360 }, 30);
    gestures.move(2, { x: 300, y: 360 }, 30);
    expect(new Set(kinds())).toEqual(new Set(["zoom"]));
    const factor = emitted.reduce((product, gesture) => product * (gesture.kind === "zoom" ? gesture.factor : 1), 1);
    expect(factor).toBeCloseTo(2);
  });

  test("a quick two-finger tap is a right click, at the cursor in trackpad mode", () => {
    for (const [mode, point] of [["touch", { x: 150, y: 100 }], ["trackpad", null]] as const) {
      const { gestures, emitted } = recognizer(mode);
      gestures.down(1, { x: 100, y: 100 }, 0);
      gestures.down(2, { x: 200, y: 100 }, 20);
      gestures.up(1, 100);
      gestures.up(2, 110);
      expect(emitted).toEqual([{ kind: "click", point, button: "right", count: 1 }]);
    }
  });

  test("trackpad: a finger moves the cursor; tap then press and move drags", () => {
    const { gestures, emitted, tap, kinds } = recognizer("trackpad");
    gestures.down(1, { x: 0, y: 0 }, 0);
    gestures.move(1, { x: 30, y: 0 }, 16);
    gestures.up(1, 30);
    expect(emitted).toEqual([{ kind: "cursor", dx: 30, dy: 0, dt: 16 }]);
    tap(50, 50, 1_000);
    gestures.down(1, { x: 50, y: 50 }, 1_150);
    gestures.move(1, { x: 80, y: 50 }, 1_200);
    gestures.up(1, 1_250);
    expect(kinds().slice(1)).toEqual(["click", "drag", "cursor", "drag"]);
  });

  test("scroll mode scrolls with one finger", () => {
    const { gestures, emitted } = recognizer("scroll");
    gestures.down(1, { x: 10, y: 100 }, 0);
    gestures.move(1, { x: 10, y: 60 }, 16);
    expect(emitted).toEqual([{ kind: "scroll", point: { x: 10, y: 100 }, dx: 0, dy: -40 }]);
  });

  test("scroll mode drags after a hold, and right-clicks when the held finger lifts", () => {
    const { gestures, emitted, hold } = recognizer("scroll");
    const start = { x: 10, y: 100 };
    gestures.down(1, start, 0);
    hold();
    gestures.move(1, { x: 60, y: 100 }, 600);
    gestures.up(1, 700);
    expect(emitted).toEqual([
      { kind: "hold", point: start },
      { kind: "drag", phase: "start", point: start },
      { kind: "drag", phase: "move", point: { x: 60, y: 100 } },
      { kind: "drag", phase: "end", point: { x: 60, y: 100 } },
    ]);
    emitted.length = 0;
    gestures.down(2, start, 2_000);
    hold();
    gestures.up(2, 2_600);
    expect(emitted).toEqual([{ kind: "hold", point: start }, { kind: "long-press", point: start }]);
  });

  test("scroll mode taps, and a swipe is never a late hold", () => {
    const { gestures, tap, kinds, hold } = recognizer("scroll");
    tap(10, 100, 0);
    gestures.down(1, { x: 10, y: 100 }, 1_000);
    gestures.move(1, { x: 10, y: 60 }, 1_016);
    hold();
    gestures.up(1, 1_700);
    expect(kinds()).toEqual(["click", "scroll"]);
  });

  test("view mode only zooms and pans", () => {
    const { gestures, tap, kinds, hold } = recognizer("view");
    tap(10, 10, 0);
    gestures.down(1, { x: 10, y: 10 }, 500);
    hold();
    gestures.move(1, { x: 60, y: 10 }, 520);
    gestures.down(2, { x: 200, y: 10 }, 540);
    gestures.move(2, { x: 201, y: 40 }, 560);
    gestures.up(1, 600);
    gestures.up(2, 610);
    expect(kinds()).toEqual(["pan", "zoom"]);
  });
});

describe("desktop input", () => {
  test("WheelAccumulator emits whole notches, keeps the remainder and caps bursts", () => {
    const wheel = new WheelAccumulator();
    expect(wheel.add(0, 0.6)).toBeNull();
    expect(wheel.add(0, 0.6)).toEqual({ dx: 0, dy: 1 });
    expect(wheel.add(0, 0.9)).toEqual({ dx: 0, dy: 1 });
    expect(wheel.add(-90, 0)).toEqual({ dx: -20, dy: 0 });
    wheel.add(0, 0.9);
    wheel.reset();
    expect(wheel.add(0, 0.2)).toBeNull();
  });

  test("LatestPerFrame emits the newest value per interval, and flushes in order", () => {
    const emitted: number[] = [];
    let frames: ((at: number) => void)[] = [];
    const latest = new LatestPerFrame<number>((value) => emitted.push(value), 16, (run) => frames.push(run));
    const frame = (at: number) => {
      const due = frames;
      frames = [];
      for (const run of due) run(at);
    };
    latest.push(1);
    latest.push(2);
    frame(0);
    expect(emitted).toEqual([2]);
    latest.push(3);
    frame(8);
    expect(emitted).toEqual([2]);
    frame(16);
    expect(emitted).toEqual([2, 3]);
    latest.push(4);
    latest.flush();
    frame(32);
    expect(emitted).toEqual([2, 3, 4]);
  });

  test("StreamStats reports a window and starts over", () => {
    const stats = new StreamStats(0);
    stats.receive(125_000);
    stats.draw();
    stats.draw();
    stats.drop();
    expect(stats.take(2_000)).toEqual({ fps: 1, kbps: 500, rttMs: null, dropped: 1 });
    expect(stats.take(3_000)).toEqual({ fps: 0, kbps: 0, rttMs: null, dropped: 0 });
  });

  test("parseDesktopCommand accepts the contract's commands only", () => {
    expect(parseDesktopCommand({ kind: "key", key: "c", modifiers: ["ctrl", "ctrl"] })).toEqual({ kind: "key", key: "c", modifiers: ["ctrl"] });
    expect(parseDesktopCommand({ kind: "pointer-mode", mode: "scroll" })).toEqual({ kind: "pointer-mode", mode: "scroll" });
    expect(parseDesktopCommand({ kind: "keyboard", open: true })).toEqual({ kind: "keyboard", open: true });
    for (const bad of [
      null,
      "zoom-reset",
      { kind: "key", key: "nope", modifiers: [] },
      { kind: "key", key: "c", modifiers: ["hyper"] },
      { kind: "pointer-mode", mode: "x" },
      { kind: "text", text: "" },
      { kind: "other" },
    ]) {
      expect(parseDesktopCommand(bad)).toBeNull();
    }
  });
});

const press = (key: string, code: string, held: Partial<KeyLike> = {}): KeyLike => ({ key, code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...held });

describe("desktop keys", () => {
  test("named keys and shortcuts are key presses", () => {
    expect(keyEventInput(press("ArrowLeft", "ArrowLeft", { shiftKey: true }), true)).toEqual({ type: "key", key: "left", action: "press", modifiers: ["shift"] });
    expect(keyEventInput(press("F5", "F5"), false)).toEqual({ type: "key", key: "f5", action: "press", modifiers: [] });
    expect(keyEventInput(press("C", "KeyC", { ctrlKey: true, shiftKey: true }), true)).toEqual({ type: "key", key: "c", action: "press", modifiers: ["ctrl", "shift"] });
    expect(keyEventInput(press("-", "Minus", { metaKey: true }), true)).toEqual({ type: "key", key: "minus", action: "press", modifiers: ["meta"] });
  });

  test("a shortcut follows the typed letter, and the physical key when the letter is not Latin", () => {
    expect(keyEventInput(press("a", "KeyQ", { ctrlKey: true }), true)).toMatchObject({ key: "a" });
    expect(keyEventInput(press("с", "KeyC", { ctrlKey: true }), true)).toMatchObject({ key: "c" });
  });

  test("characters are text unless the text field sends them", () => {
    expect(keyEventInput(press("A", "KeyA", { shiftKey: true }), false)).toEqual({ type: "text", text: "A" });
    expect(keyEventInput(press("a", "KeyA"), true)).toBeNull();
    expect(keyEventInput(press("@", "KeyQ", { ctrlKey: true, altKey: true, altGraph: true }), false)).toEqual({ type: "text", text: "@" });
  });

  test("bare modifiers, soft keyboard keys and composition are ignored", () => {
    expect(keyEventInput(press("Control", "ControlLeft", { ctrlKey: true }), false)).toBeNull();
    expect(keyEventInput(press("Unidentified", ""), true)).toBeNull();
    expect(keyEventInput(press("Enter", "Enter", { isComposing: true }), true)).toBeNull();
  });

  test("text field changes become text, Enter and Backspace the contract accepts", () => {
    const enter: DesktopInputEvent = { type: "key", key: "enter", action: "press", modifiers: [] };
    const backspace: DesktopInputEvent = { type: "key", key: "backspace", action: "press", modifiers: [] };
    expect(textFieldInput("_", "_hi\nyou", 300)).toEqual([{ type: "text", text: "hi" }, enter, { type: "text", text: "you" }]);
    expect(textFieldInput("_", "", 300)).toEqual([backspace]);
    expect(textFieldInput("_teh", "_the", 300)).toEqual([backspace, backspace, { type: "text", text: "he" }]);
    for (const event of textFieldInput("", "x".repeat(700), 300)) expect(DesktopInputEventSchema.safeParse(event).success).toBe(true);
  });

  test("chunkText never splits a code point", () => {
    expect(chunkText("ab😀c", 3)).toEqual(["ab", "😀c"]);
  });
});
