import { DesktopInputEventSchema, type DesktopButton, type DesktopInputEvent, type DesktopKey } from "@tesseract/protocol";
import { BURST_GAP_MS, MAX_QUEUED_EVENTS, WINDOW_BOUNDS_TTL_MS } from "./constants";
import { pointIn } from "./coords";
import type { InputAction, InputBackend, InputTarget, Point, Rect } from "./types";

export interface InjectorDeps {
  backend: InputBackend;
  /** Asked again right before each event is injected, so a revoked viewer's queued input never runs. */
  allowed(viewerId: string): boolean;
  onError?(error: unknown): void;
  now?(): number;
}

interface Job {
  viewerId: string;
  target: InputTarget;
  event: DesktopInputEvent;
}

interface Held {
  buttons: Set<DesktopButton>;
  keys: Set<DesktopKey>;
  at: Point;
  scroll: Point;
}

// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;

/** Free text as typed runs, with line breaks and tabs as key presses (helpers disagree on control characters). */
export function textActions(text: string): InputAction[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/([\n\t])/)
    .flatMap((part): InputAction[] => {
      if (part === "\n") return press("enter");
      if (part === "\t") return press("tab");
      const clean = part.replace(CONTROL_CHARACTERS, "");
      return clean ? [{ op: "text", text: clean }] : [];
    });
}

function press(key: DesktopKey): InputAction[] {
  return [
    { op: "key", key, down: true },
    { op: "key", key, down: false },
  ];
}

function sameTarget(a: InputTarget, b: InputTarget): boolean {
  if (a.kind === "window") return b.kind === "window" && a.nativeId === b.nativeId;
  return b.kind === "screen" && a.rect === b.rect;
}

/** Turns viewers' events into native actions, one at a time and in order, without blocking the caller. */
export class RemoteInputInjector {
  private readonly queue: Job[] = [];
  private readonly held = new Map<string, Held>();
  private readonly windows = new Map<string, { rect: Rect | null; at: number }>();
  private running: Promise<void> | null = null;
  private lastInputAt = Number.NEGATIVE_INFINITY;
  private lastWindow: string | null = null;

  constructor(private readonly deps: InjectorDeps) {}

  inject(viewerId: string, target: InputTarget, input: unknown): boolean {
    const parsed = DesktopInputEventSchema.safeParse(input);
    if (!parsed.success || !this.deps.allowed(viewerId)) return false;
    const job: Job = { viewerId, target, event: parsed.data };
    const last = this.queue.at(-1);
    if (last && last.event.type === "move" && job.event.type === "move" && last.viewerId === viewerId && sameTarget(last.target, target)) {
      this.queue[this.queue.length - 1] = job;
    } else if (this.queue.length >= MAX_QUEUED_EVENTS) {
      const move = this.queue.findIndex((entry) => entry.event.type === "move");
      if (move === -1) return false;
      this.queue.splice(move, 1);
      this.queue.push(job);
    } else {
      this.queue.push(job);
    }
    this.run();
    return true;
  }

  /** Drops the viewer's queued input and lifts every button and key it still holds. */
  release(viewerId: string): Promise<void> {
    for (let index = this.queue.length - 1; index >= 0; index--) {
      if (this.queue[index]?.viewerId === viewerId) this.queue.splice(index, 1);
    }
    return this.idle().then(() => this.lift(viewerId));
  }

  async releaseAll(): Promise<void> {
    this.queue.length = 0;
    await this.idle();
    for (const viewerId of [...this.held.keys()]) await this.lift(viewerId);
  }

  idle(): Promise<void> {
    return this.running ?? Promise.resolve();
  }

  private run(): void {
    this.running ??= this.drain().finally(() => {
      this.running = null;
    });
  }

  private async drain(): Promise<void> {
    for (let job = this.queue.shift(); job; job = this.queue.shift()) {
      try {
        await this.execute(job);
      } catch (error) {
        this.deps.onError?.(error);
      }
    }
  }

  private async lift(viewerId: string): Promise<void> {
    const held = this.held.get(viewerId);
    if (!held) return;
    this.held.delete(viewerId);
    const actions: InputAction[] = [
      ...[...held.buttons].map((button): InputAction => ({ op: "button", button, down: false, ...held.at, count: 1 })),
      ...[...held.keys].reverse().map((key): InputAction => ({ op: "key", key, down: false })),
    ];
    if (actions.length === 0) return;
    await this.deps.backend.perform(actions).catch((error: unknown) => this.deps.onError?.(error));
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private async execute(job: Job): Promise<void> {
    if (!this.deps.allowed(job.viewerId)) return;
    await this.raise(job.target);
    const rect = "x" in job.event ? await this.rectOf(job.target) : null;
    if ("x" in job.event && !rect) return;
    // The window lookup may have taken a while: the grant can be gone by now.
    if (!this.deps.allowed(job.viewerId)) return;
    const actions = this.actions(job, rect);
    if (actions.length > 0) await this.deps.backend.perform(actions);
    this.lastInputAt = this.now();
  }

  private async raise(target: InputTarget): Promise<void> {
    if (target.kind !== "window") {
      this.lastWindow = null;
      return;
    }
    if (this.lastWindow === target.nativeId && this.now() - this.lastInputAt < BURST_GAP_MS) return;
    // Set only once it worked: after a failure the next event has to raise the window again, not type elsewhere.
    this.lastWindow = null;
    this.windows.delete(target.nativeId);
    await this.deps.backend.activate(target.nativeId);
    this.lastWindow = target.nativeId;
  }

  private async rectOf(target: InputTarget): Promise<Rect | null> {
    if (target.kind === "screen") return target.rect;
    const cached = this.windows.get(target.nativeId);
    if (cached && this.now() - cached.at < WINDOW_BOUNDS_TTL_MS) return cached.rect;
    const rect = await this.deps.backend.bounds(target.nativeId);
    this.windows.set(target.nativeId, { rect, at: this.now() });
    return rect;
  }

  private heldBy(viewerId: string): Held {
    let held = this.held.get(viewerId);
    if (!held) {
      held = { buttons: new Set(), keys: new Set(), at: { x: 0, y: 0 }, scroll: { x: 0, y: 0 } };
      this.held.set(viewerId, held);
    }
    return held;
  }

  private actions(job: Job, rect: Rect | null): InputAction[] {
    const { event } = job;
    const held = this.heldBy(job.viewerId);
    if ("x" in event && rect) held.at = pointIn(rect, event);
    const at = held.at;
    switch (event.type) {
      case "move":
        return [{ op: "move", ...at }];
      case "button":
        if (event.action === "down") held.buttons.add(event.button);
        else held.buttons.delete(event.button);
        return [
          { op: "move", ...at },
          { op: "button", button: event.button, down: event.action === "down", ...at, count: 1 },
        ];
      case "click":
        held.buttons.delete(event.button);
        return [
          { op: "move", ...at },
          { op: "button", button: event.button, down: true, ...at, count: event.count },
          { op: "button", button: event.button, down: false, ...at, count: event.count },
        ];
      case "scroll": {
        const total = { x: held.scroll.x + event.dx, y: held.scroll.y + event.dy };
        const notches = { x: Math.trunc(total.x), y: Math.trunc(total.y) };
        held.scroll = { x: total.x - notches.x, y: total.y - notches.y };
        if (notches.x === 0 && notches.y === 0) return [];
        return [
          { op: "move", ...at },
          { op: "scroll", dx: notches.x, dy: notches.y },
        ];
      }
      case "key":
        return this.keyActions(held, event);
      case "text":
        return textActions(event.text);
    }
  }

  private keyActions(held: Held, event: Extract<DesktopInputEvent, { type: "key" }>): InputAction[] {
    const modifiers = [...new Set(event.modifiers)].filter((modifier) => modifier !== event.key && !held.keys.has(modifier));
    if (event.action === "down") {
      const keys: DesktopKey[] = [...modifiers, event.key];
      keys.forEach((key) => held.keys.add(key));
      return keys.map((key) => ({ op: "key", key, down: true }));
    }
    if (event.action === "up") {
      const keys: DesktopKey[] = [event.key, ...new Set(event.modifiers)].filter((key, index, all) => all.indexOf(key) === index);
      keys.forEach((key) => held.keys.delete(key));
      return keys.map((key) => ({ op: "key", key, down: false }));
    }
    held.keys.delete(event.key);
    return [
      ...modifiers.map((key): InputAction => ({ op: "key", key, down: true })),
      ...press(event.key),
      ...[...modifiers].reverse().map((key): InputAction => ({ op: "key", key, down: false })),
    ];
  }
}
