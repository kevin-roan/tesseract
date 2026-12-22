import { DESKTOP_POINTER_MODES, type DesktopPageCommand } from "@tesseract/protocol/bridge";
import { DESKTOP_LIMITS, type DesktopKey, type DesktopModifier } from "@tesseract/protocol/desktop";
import { isDesktopKey, isDesktopModifier } from "./desktop-keys";
import { clamp } from "./gestures";

/** A validated app command: its key and modifiers are ones the contract knows. */
export type DesktopCommand = Exclude<DesktopPageCommand, { kind: "key" }> | { kind: "key"; key: DesktopKey; modifiers: DesktopModifier[] };

export function parseDesktopCommand(value: unknown): DesktopCommand | null {
  if (typeof value !== "object" || value === null) return null;
  const command = value as Record<string, unknown>;
  switch (command.kind) {
    case "request-control":
    case "release-control":
    case "zoom-reset":
      return { kind: command.kind };
    case "pointer-mode": {
      const mode = DESKTOP_POINTER_MODES.find((name) => name === command.mode);
      return mode ? { kind: "pointer-mode", mode } : null;
    }
    case "keyboard":
      return typeof command.open === "boolean" ? { kind: "keyboard", open: command.open } : null;
    case "text":
      return typeof command.text === "string" && command.text ? { kind: "text", text: command.text } : null;
    case "key": {
      const { key, modifiers = [] } = command;
      if (typeof key !== "string" || !isDesktopKey(key) || !Array.isArray(modifiers)) return null;
      const names = modifiers.filter((name): name is DesktopModifier => typeof name === "string" && isDesktopModifier(name));
      return names.length === modifiers.length ? { kind: "key", key, modifiers: [...new Set(names)] } : null;
    }
    default:
      return null;
  }
}

/** Collects fractional wheel notches and hands out whole ones, keeping the remainder per axis. */
export class WheelAccumulator {
  private x = 0;
  private y = 0;

  add(dx: number, dy: number): { dx: number; dy: number } | null {
    this.x += dx;
    this.y += dy;
    const whole = { dx: Math.trunc(this.x), dy: Math.trunc(this.y) };
    if (whole.dx === 0 && whole.dy === 0) return null;
    this.x -= whole.dx;
    this.y -= whole.dy;
    const limit = DESKTOP_LIMITS.maxScroll;
    return { dx: clamp(whole.dx, -limit, limit), dy: clamp(whole.dy, -limit, limit) };
  }

  reset(): void {
    this.x = 0;
    this.y = 0;
  }
}

/** Keeps only the newest value and emits it on an animation frame, at most once per `intervalMs`. */
export class LatestPerFrame<T> {
  private pending: { value: T } | null = null;
  private scheduled = false;
  private lastAt = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly emit: (value: T) => void,
    private readonly intervalMs: number,
    private readonly requestFrame: (run: (at: number) => void) => void,
  ) {}

  push(value: T): void {
    this.pending = { value };
    this.request();
  }

  /** Emits the pending value now, so an event that must follow it keeps its order. */
  flush(): void {
    const pending = this.pending;
    this.pending = null;
    if (pending) this.emit(pending.value);
  }

  clear(): void {
    this.pending = null;
  }

  private request(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    this.requestFrame((at) => {
      this.scheduled = false;
      if (!this.pending) return;
      // Frame times jitter by about a millisecond; without the slack a 60 Hz screen would skip every other frame.
      if (at - this.lastAt < this.intervalMs - 2) {
        this.request();
        return;
      }
      this.lastAt = at;
      this.flush();
    });
  }
}

/** Counts of the current stats window; `dropped` frames arrived but were never drawn. */
export class StreamStats {
  private bytes = 0;
  private drawn = 0;
  private dropped = 0;
  private since: number;

  constructor(now: number) {
    this.since = now;
  }

  receive(bytes: number): void {
    this.bytes += bytes;
  }

  draw(): void {
    this.drawn += 1;
  }

  drop(): void {
    this.dropped += 1;
  }

  take(now: number): { fps: number; kbps: number; rttMs: null; dropped: number } {
    const seconds = Math.max(now - this.since, 1) / 1000;
    const stats = { fps: Math.round(this.drawn / seconds), kbps: Math.round((this.bytes * 8) / 1000 / seconds), rttMs: null, dropped: this.dropped };
    this.bytes = 0;
    this.drawn = 0;
    this.dropped = 0;
    this.since = now;
    return stats;
  }
}
