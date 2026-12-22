import { DESKTOP_LIMITS, DesktopSourceSchema, type DesktopSource } from "@tesseract/protocol";
import { Hyprland, type HyprlandWindow, type RunCommand } from "../hyprland";
import { runCommand } from "../process";
import type { SourceEntry } from "./sources";

export const GRIM = "grim";
export const HYPRLAND_MAX_FPS = 20;
/** A still picture is looked at less often, until something moves again. */
export const STILL_INTERVAL_MS = 250;
export const STILL_AFTER_MS = 2_000;
const FRAME_TIMEOUT_MS = 5_000;
const FRAME_QUALITY = "80";
const THUMBNAIL_QUALITY = "70";
const THUMBNAIL_JOBS = 3;
const MAX_FAILURES = 3;
const SCREEN = "screen:hypr:";
const WINDOW = "window:hypr:";

/** `grim`'s arguments for one of our source ids, or null for any other id. */
export function grimTarget(sourceId: string): string[] | null {
  if (!DesktopSourceSchema.shape.id.safeParse(sourceId).success) return null;
  if (sourceId.startsWith(SCREEN)) return ["-o", sourceId.slice(SCREEN.length)];
  if (sourceId.startsWith(WINDOW)) return ["-T", sourceId.slice(WINDOW.length)];
  return null;
}

/** Lists and captures Hyprland's screens and windows without the portal's picker. */
export class HyprlandCapture {
  private usable = false;

  constructor(
    private readonly env: NodeJS.ProcessEnv,
    private readonly hyprland = new Hyprland(env),
    private readonly run: RunCommand = runCommand,
  ) {}

  /** Needs hyprctl and a grim that can capture single windows (1.5). Asked again until it works. */
  async probe(): Promise<boolean> {
    if (this.usable) return true;
    const [help, monitors] = await Promise.all([this.run(GRIM, ["-h"], { env: this.env, timeoutMs: FRAME_TIMEOUT_MS }), this.hyprland.monitors().catch(() => [])]);
    this.usable = monitors.length > 0 && /^\s*-T\s/m.test(`${help.stdout}\n${help.stderr}`);
    return this.usable;
  }

  ready(): boolean {
    return this.usable;
  }

  async list(thumbnails: boolean, hidden: (window: HyprlandWindow) => boolean): Promise<SourceEntry[]> {
    const [monitors, windows] = await Promise.all([this.hyprland.monitors(), this.hyprland.windows()]);
    const base = { thumbnail: false } as const;
    const name = (value: string) => value.slice(0, DESKTOP_LIMITS.maxSourceNameLength);
    const entries: SourceEntry[] = [
      ...[...monitors]
        .sort((a, b) => Number(b.focused) - Number(a.focused))
        .map((monitor, index): SourceEntry => {
          const source: DesktopSource = { ...base, id: `${SCREEN}${monitor.name}`, kind: "screen", name: name(monitor.label), appName: null, width: monitor.width, height: monitor.height, primary: index === 0 };
          return { source, target: { kind: "screen", rect: monitor.rect }, thumbnail: null };
        }),
      ...windows
        .filter((window) => !hidden(window))
        .map((window): SourceEntry => {
          const { width, height } = window.rect;
          const source: DesktopSource = { ...base, id: `${WINDOW}${window.stableId}`, kind: "window", name: name(window.title), appName: window.appName && name(window.appName), width, height, primary: false };
          return { source, target: { kind: "window", nativeId: window.stableId }, thumbnail: null };
        }),
    ]
      .filter((entry) => DesktopSourceSchema.safeParse(entry.source).success)
      .slice(0, DESKTOP_LIMITS.maxSources);
    if (thumbnails) await this.addThumbnails(entries);
    return entries;
  }

  /** One JPEG of a source, or null when it cannot be captured (closed, unplugged). */
  async grab(sourceId: string, options: { scale?: number; quality?: string } = {}): Promise<Uint8Array | null> {
    const target = grimTarget(sourceId);
    if (!target) return null;
    const scale = options.scale ? ["-s", options.scale.toFixed(3)] : [];
    const args = ["-c", ...scale, ...target, "-t", "jpeg", "-q", options.quality ?? FRAME_QUALITY, "-"];
    const result = await this.run(GRIM, args, { env: this.env, timeoutMs: FRAME_TIMEOUT_MS, encoding: "latin1" });
    return result.code === 0 && result.stdout ? Buffer.from(result.stdout, "latin1") : null;
  }

  private async addThumbnails(entries: SourceEntry[]): Promise<void> {
    const waiting = [...entries];
    const work = async () => {
      for (let entry = waiting.shift(); entry; entry = waiting.shift()) {
        const scale = Math.min(1, DESKTOP_LIMITS.thumbnailMaxWidth / (entry.source.width ?? DESKTOP_LIMITS.thumbnailMaxWidth));
        const image = await this.grab(entry.source.id, { scale, quality: THUMBNAIL_QUALITY });
        if (!image || image.length > DESKTOP_LIMITS.maxThumbnailBytes) continue;
        entry.thumbnail = image;
        entry.source.thumbnail = true;
      }
    };
    await Promise.all(Array.from({ length: THUMBNAIL_JOBS }, work));
  }
}

export interface FramePollerDeps {
  grab(): Promise<Uint8Array | null>;
  onFrame(jpeg: Uint8Array): void;
  /** The source stopped answering. */
  onGone(): void;
}

/** Grabs one frame after the other, passes on only those that changed, and slows down while nothing does. */
export class FramePoller {
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private last: Uint8Array | null = null;
  private changedAt = 0;
  private failures = 0;

  constructor(
    private readonly deps: FramePollerDeps,
    private maxFps: number,
  ) {}

  start(): void {
    this.changedAt = Date.now();
    void this.tick();
  }

  tune(maxFps: number): void {
    this.maxFps = maxFps;
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  private async tick(): Promise<void> {
    const startedAt = Date.now();
    const frame = await this.deps.grab().catch(() => null);
    if (this.stopped) return;
    if (!frame) {
      if (++this.failures >= MAX_FAILURES) {
        this.stop();
        this.deps.onGone();
        return;
      }
    } else {
      this.failures = 0;
      if (!this.last || Buffer.compare(this.last, frame) !== 0) {
        this.last = frame;
        this.changedAt = Date.now();
        this.deps.onFrame(frame);
      }
    }
    const still = Date.now() - this.changedAt > STILL_AFTER_MS;
    const interval = Math.max(1000 / Math.min(this.maxFps, HYPRLAND_MAX_FPS), still ? STILL_INTERVAL_MS : 0);
    this.timer = setTimeout(() => void this.tick(), Math.max(0, interval - (Date.now() - startedAt)));
  }
}
