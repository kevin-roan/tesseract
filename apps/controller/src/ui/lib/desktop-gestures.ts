import type { DesktopPointerMode } from "@tesseract/protocol/bridge";
import { distance, type Point } from "./gestures";

/** The app's pointer mode, or `view` when the viewer has no control (gestures only zoom and pan). */
export type DesktopGestureMode = DesktopPointerMode | "view";

export type DesktopGestureOptions = {
  /** Longest press that still counts as a tap in trackpad mode, and as a two-finger tap. */
  tapMs: number;
  /** Next tap within this long after a tap is a double (then triple) click. */
  doubleTapMs: number;
  /** Finger travel (client px) below which a touch is still a tap. */
  tapSlop: number;
  /** A still finger held this long is a right click (touch mode), or can then drag (scroll mode). */
  longPressMs: number;
  /** A touch-mode drag presses the button only this long after touch-down, so a late second finger can still scroll. */
  dragDelayMs: number;
  /** Change of the two-finger distance (client px) that makes a two-finger gesture a pinch. */
  pinchSlop: number;
  /** Travel (client px) up to which one of two fingers still counts as resting, so its jitter decides nothing. */
  stillSlop: number;
  /** Two-finger centroid travel (client px) that makes it a scroll, when both fingers move the same way. */
  scrollSlop: number;
};

export type DesktopButtonName = "left" | "right";

/** `point: null` means at the trackpad cursor. */
export type DesktopGesture =
  | { kind: "click"; point: Point | null; button: DesktopButtonName; count: number }
  | { kind: "long-press"; point: Point }
  /** Scroll mode: the finger was held, so moving it now drags and lifting it is a right click. */
  | { kind: "hold"; point: Point }
  | { kind: "drag"; phase: "start" | "move" | "end"; point: Point | null }
  | { kind: "cursor"; dx: number; dy: number; dt: number }
  | { kind: "scroll"; point: Point | null; dx: number; dy: number }
  | { kind: "zoom"; center: Point; factor: number; dx: number; dy: number }
  | { kind: "pan"; dx: number; dy: number };

export type Schedule = (run: () => void, ms: number) => () => void;

type Contact = { start: Point; last: Point };

type Phase =
  | { kind: "idle" }
  | { kind: "one"; id: number; startedAt: number; lastAt: number; moved: boolean; dragArmed: boolean; dragging: boolean }
  | { kind: "held" }
  | { kind: "two"; ids: [number, number]; startedAt: number; starts: [Point, Point]; startCenter: Point; startDistance: number; lastCenter: Point; lastDistance: number; as: "undecided" | "pinch" | "scroll" }
  | { kind: "rest" };

/**
 * Turns touches on the desktop page into pointer gestures.
 *
 * - one finger: tap = click (taps in quick succession = double/triple click); in `touch` mode a still hold is a right
 *   click and a drag holds the left button; in `trackpad` mode it moves the cursor (tap then press and drag = drag);
 *   in `scroll` mode a drag scrolls, a hold then drag holds the left button and a hold then lift is a right click;
 *   in `view` mode a drag pans the page.
 * - two fingers: moving the same way by `scrollSlop` → scroll; otherwise the distance between them changing by
 *   `pinchSlop` → pinch (zoom and pan of the page). The first decision holds until they lift. A quick still
 *   two-finger tap is a right click. In `view` mode two fingers always zoom and pan.
 */
export class DesktopGestures {
  private readonly contacts = new Map<number, Contact>();
  private phase: Phase = { kind: "idle" };
  private mode: DesktopGestureMode;
  private lastTap: { at: number; point: Point; count: number } | null = null;
  private cancelLongPress: (() => void) | null = null;

  constructor(
    mode: DesktopGestureMode,
    private readonly options: DesktopGestureOptions,
    private readonly emit: (gesture: DesktopGesture) => void,
    private readonly schedule: Schedule,
  ) {
    this.mode = mode;
  }

  get currentMode(): DesktopGestureMode {
    return this.mode;
  }

  setMode(mode: DesktopGestureMode): void {
    if (mode === this.mode) return;
    this.cancel();
    this.lastTap = null;
    this.mode = mode;
  }

  down(id: number, point: Point, at: number): void {
    if (this.contacts.has(id)) return;
    this.contacts.set(id, { start: point, last: point });
    const phase = this.phase;
    if (phase.kind === "idle") {
      this.startOne(id, point, at);
      return;
    }
    if (phase.kind !== "one" || phase.dragging || this.contacts.size !== 2) return;
    this.stopLongPress();
    const [a, b] = this.pair(phase.id, id);
    const center = midpoint(a.last, b.last);
    const gap = distance(a.last, b.last);
    this.phase = {
      kind: "two",
      ids: [phase.id, id],
      startedAt: phase.moved ? Number.NEGATIVE_INFINITY : phase.startedAt,
      starts: [a.last, b.last],
      startCenter: center,
      startDistance: gap,
      lastCenter: center,
      lastDistance: gap,
      as: this.mode === "view" ? "pinch" : "undecided",
    };
  }

  move(id: number, point: Point, at: number): void {
    const contact = this.contacts.get(id);
    if (!contact) return;
    const previous = contact.last;
    contact.last = point;
    const phase = this.phase;
    if (phase.kind === "one" && id === phase.id) this.moveOne(phase, contact, previous, at);
    else if (phase.kind === "two" && phase.ids.includes(id)) this.moveTwo(phase);
  }

  up(id: number, at: number): void {
    const contact = this.contacts.get(id);
    if (!contact) return;
    this.contacts.delete(id);
    const phase = this.phase;
    if (phase.kind === "one" && id === phase.id) this.endOne(phase, contact, at);
    else if (phase.kind === "two" && phase.ids.includes(id)) this.endTwo(phase, at);
    if (this.contacts.size === 0) this.phase = { kind: "idle" };
  }

  /** Lost touches (pointercancel, mode change, socket closed): releases a held button. */
  cancel(): void {
    this.stopLongPress();
    const phase = this.phase;
    if (phase.kind === "one" && phase.dragging) this.emit({ kind: "drag", phase: "end", point: this.mode === "trackpad" ? null : (this.contacts.get(phase.id)?.last ?? null) });
    this.contacts.clear();
    this.phase = { kind: "idle" };
  }

  private startOne(id: number, point: Point, at: number): void {
    const lastTap = this.lastTap;
    const dragArmed = this.mode === "trackpad" && lastTap !== null && at - lastTap.at <= this.options.doubleTapMs;
    this.phase = { kind: "one", id, startedAt: at, lastAt: at, moved: false, dragArmed, dragging: false };
    if (this.mode !== "touch" && this.mode !== "scroll") return;
    this.cancelLongPress = this.schedule(() => {
      this.cancelLongPress = null;
      const phase = this.phase;
      if (phase.kind !== "one" || phase.id !== id || phase.moved) return;
      if (this.mode === "scroll") {
        phase.dragArmed = true;
        this.emit({ kind: "hold", point });
        return;
      }
      this.phase = { kind: "held" };
      this.lastTap = null;
      this.emit({ kind: "long-press", point });
    }, this.options.longPressMs);
  }

  private moveOne(phase: Extract<Phase, { kind: "one" }>, contact: Contact, previous: Point, at: number): void {
    if (!phase.moved && distance(contact.start, contact.last) <= this.options.tapSlop) return;
    const from = phase.moved ? previous : contact.start;
    const dx = contact.last.x - from.x;
    const dy = contact.last.y - from.y;
    const first = !phase.moved;
    phase.moved = true;
    this.stopLongPress();
    if (this.mode === "touch" || (this.mode === "scroll" && phase.dragArmed)) {
      if (!phase.dragging) {
        if (at - phase.startedAt < this.options.dragDelayMs) return;
        phase.dragging = true;
        this.emit({ kind: "drag", phase: "start", point: contact.start });
      }
      this.emit({ kind: "drag", phase: "move", point: contact.last });
    } else if (this.mode === "trackpad") {
      if (first && phase.dragArmed) {
        phase.dragging = true;
        this.emit({ kind: "drag", phase: "start", point: null });
      }
      const dt = at - phase.lastAt;
      phase.lastAt = at;
      this.emit({ kind: "cursor", dx, dy, dt });
    } else if (this.mode === "scroll") {
      this.emit({ kind: "scroll", point: contact.start, dx, dy });
    } else {
      this.emit({ kind: "pan", dx, dy });
    }
  }

  private endOne(phase: Extract<Phase, { kind: "one" }>, contact: Contact, at: number): void {
    this.stopLongPress();
    const trackpad = this.mode === "trackpad";
    if (this.mode === "touch" && phase.moved && !phase.dragging) {
      // A flick that lifted before the drag delay is still a drag.
      phase.dragging = true;
      this.emit({ kind: "drag", phase: "start", point: contact.start });
      this.emit({ kind: "drag", phase: "move", point: contact.last });
    }
    if (phase.dragging) this.emit({ kind: "drag", phase: "end", point: trackpad ? null : contact.last });
    const quick = !trackpad || at - phase.startedAt <= this.options.tapMs;
    if (phase.moved || !quick || this.mode === "view") {
      this.lastTap = null;
      return;
    }
    if (this.mode === "scroll" && phase.dragArmed) {
      this.lastTap = null;
      this.emit({ kind: "long-press", point: contact.start });
      return;
    }
    const lastTap = this.lastTap;
    const repeat =
      lastTap !== null &&
      lastTap.count < 3 &&
      phase.startedAt - lastTap.at <= this.options.doubleTapMs &&
      (trackpad || distance(contact.start, lastTap.point) <= this.options.tapSlop * 3);
    const count = repeat ? lastTap.count + 1 : 1;
    const point = repeat ? lastTap.point : contact.start;
    this.emit({ kind: "click", point: trackpad ? null : point, button: "left", count });
    this.lastTap = { at, point, count };
  }

  private moveTwo(phase: Extract<Phase, { kind: "two" }>): void {
    const [a, b] = this.pair(phase.ids[0], phase.ids[1]);
    const center = midpoint(a.last, b.last);
    const gap = distance(a.last, b.last);
    if (phase.as === "undecided") {
      const decided = this.decideTwo(phase, a.last, b.last);
      if (!decided) return;
      phase.as = decided;
    }
    if (phase.as === "pinch") {
      const factor = phase.lastDistance > 0 && gap > 0 ? gap / phase.lastDistance : 1;
      this.emit({ kind: "zoom", center: phase.lastCenter, factor, dx: center.x - phase.lastCenter.x, dy: center.y - phase.lastCenter.y });
    } else {
      this.emit({ kind: "scroll", point: this.mode === "trackpad" ? null : phase.startCenter, dx: center.x - phase.lastCenter.x, dy: center.y - phase.lastCenter.y });
    }
    phase.lastCenter = center;
    phase.lastDistance = gap;
  }

  /**
   * Each finger's move arrives as its own event, so in a fast swipe the first one alone changes the distance a lot.
   * One moving finger is therefore a pinch only well past `pinchSlop`; before that, wait for the other one.
   */
  private decideTwo(phase: Extract<Phase, { kind: "two" }>, a: Point, b: Point): "pinch" | "scroll" | null {
    const { pinchSlop, scrollSlop, stillSlop } = this.options;
    const [startA, startB] = phase.starts;
    const spread = Math.abs(distance(a, b) - phase.startDistance);
    const bothMoved = distance(a, startA) > stillSlop && distance(b, startB) > stillSlop;
    if (!bothMoved) return spread > pinchSlop * 3 ? "pinch" : null;
    const sameWay = (a.x - startA.x) * (b.x - startB.x) + (a.y - startA.y) * (b.y - startB.y) > 0;
    if (sameWay) return distance(midpoint(a, b), phase.startCenter) > scrollSlop ? "scroll" : null;
    return spread > pinchSlop ? "pinch" : null;
  }

  private endTwo(phase: Extract<Phase, { kind: "two" }>, at: number): void {
    this.lastTap = null;
    this.phase = { kind: "rest" };
    if (phase.as !== "undecided" || this.mode === "view" || at - phase.startedAt > this.options.tapMs) return;
    this.emit({ kind: "click", point: this.mode === "trackpad" ? null : phase.startCenter, button: "right", count: 1 });
  }

  private pair(first: number, second: number): [Contact, Contact] {
    const a = this.contacts.get(first);
    const b = this.contacts.get(second);
    if (!a || !b) throw new Error("Missing contact");
    return [a, b];
  }

  private stopLongPress(): void {
    this.cancelLongPress?.();
    this.cancelLongPress = null;
  }
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
