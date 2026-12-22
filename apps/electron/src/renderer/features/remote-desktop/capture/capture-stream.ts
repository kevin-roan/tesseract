import type { CaptureSize, CaptureStart } from "../../../../shared/contracts/remoteDesktop";
import { CONGESTION_PAUSE_MS, KEY_FRAME_INTERVAL_MS, RETRY_DELAY_MS } from "./constants";
import { createEncoder, type FrameEncoder } from "./encoders";
import { openFrames, type FrameSource } from "./frames";
import { PushedFrames } from "./pushed-frames";
import { targetSize, type Size } from "./model";

export interface CaptureOutput {
  started(size: CaptureSize): void;
  /** Resolves true while the connection is congested. */
  frame(keyFrame: boolean, data: Uint8Array): Promise<boolean>;
  ended(reason: "source-gone" | "error", message: string | null): void;
}

export interface CaptureStreamDeps {
  open?: typeof openFrames;
  encoder?: typeof createEncoder;
  scale?(frame: VideoFrame, size: Size, timestamp: number): VideoFrame;
}

function scaleFrame(): (frame: VideoFrame, size: Size, timestamp: number) => VideoFrame {
  const canvas = new OffscreenCanvas(2, 2);
  const context = canvas.getContext("2d", { alpha: false });
  return (frame, size, timestamp) => {
    if (frame.displayWidth === size.width && frame.displayHeight === size.height) return new VideoFrame(frame, { timestamp });
    if (canvas.width !== size.width || canvas.height !== size.height) {
      canvas.width = size.width;
      canvas.height = size.height;
    }
    context?.drawImage(frame, 0, 0, size.width, size.height);
    return new VideoFrame(canvas, { timestamp });
  };
}

/**
 * One captured source. Chromium delivers a frame only when the screen changes, so the latest one is kept: a skipped
 * frame is still sent once there is room, and a key frame can be made while nothing moves.
 */
export class CaptureStream {
  private readonly encoder: FrameEncoder;
  private readonly scale: NonNullable<CaptureStreamDeps["scale"]>;
  private source: FrameSource | null = null;
  private latest: VideoFrame | null = null;
  private dirty = false;
  private keyFrame = true;
  private size: Size | null = null;
  private native: Size | null = null;
  private maxFps: number;
  private bitRate: number;
  private lastSentAt = 0;
  private lastKeyAt = 0;
  private pausedUntil = 0;
  private configuring = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(
    private readonly request: CaptureStart,
    private readonly output: CaptureOutput,
    private readonly deps: CaptureStreamDeps = {},
  ) {
    this.maxFps = request.maxFps;
    this.bitRate = request.bitRate;
    this.scale = deps.scale ?? scaleFrame();
    this.encoder = (deps.encoder ?? createEncoder)(request.codec, {
      onChunk: (data, keyFrame) => void this.deliver(data, keyFrame),
      onError: (error) => this.fail(error),
    });
  }

  async run(): Promise<void> {
    try {
      const source = this.request.pushed ? this.pushed : await (this.deps.open ?? openFrames)(this.request.captureId, this.request.maxFps);
      if (this.closed) {
        source.stop();
        return;
      }
      this.source = source;
      await source.read((frame) => this.receive(frame));
      this.end("source-gone", null);
    } catch (error) {
      this.fail(error);
    }
  }

  /** A picture for a `pushed` stream. */
  push(jpeg: Uint8Array): void {
    this.pushed.push(jpeg);
  }

  requestKeyFrame(): void {
    this.keyFrame = true;
    this.schedule();
  }

  tune(bitRate: number, maxFps: number): void {
    const reconfigure = bitRate !== this.bitRate;
    this.bitRate = bitRate;
    this.maxFps = maxFps;
    if (reconfigure && this.size) void this.configure();
  }

  stop(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.source?.stop();
    this.latest?.close();
    this.latest = null;
    this.encoder.close();
  }

  private end(reason: "source-gone" | "error", message: string | null): void {
    if (this.closed) return;
    this.stop();
    this.output.ended(reason, message);
  }

  private fail(error: unknown): void {
    this.end("error", error instanceof Error ? error.message : String(error));
  }

  private receive(frame: VideoFrame): void {
    if (this.closed) {
      frame.close();
      return;
    }
    this.latest?.close();
    this.latest = frame;
    this.dirty = true;
    const native = { width: frame.displayWidth, height: frame.displayHeight };
    if (native.width !== this.native?.width || native.height !== this.native.height) this.resize(native);
    this.schedule();
  }

  private resize(native: Size): void {
    this.native = native;
    const size = targetSize(native, this.request.maxSize);
    if (size.width === this.size?.width && size.height === this.size.height) return;
    this.size = size;
    void this.configure();
  }

  private async configure(): Promise<void> {
    if (this.configuring) return;
    this.configuring = true;
    let announced: Size | null = null;
    try {
      for (;;) {
        const { size, bitRate, native } = this;
        if (!size || !native || this.closed) return;
        await this.encoder.configure({ ...size, bitRate, maxFps: this.request.maxFps });
        if (this.closed) return;
        this.keyFrame = true;
        if (size === this.size && bitRate === this.bitRate) {
          announced = size;
          break;
        }
      }
      if (announced !== this.announced && this.native) {
        this.announced = announced;
        this.output.started({ ...announced, sourceWidth: this.native.width, sourceHeight: this.native.height });
      }
    } catch (error) {
      this.fail(error);
    } finally {
      this.configuring = false;
      this.schedule();
    }
  }

  private announced: Size | null = null;
  private readonly pushed = new PushedFrames();

  private schedule(delay = 0): void {
    if (this.closed || this.timer) return;
    const due = Math.max(this.lastSentAt + 1000 / this.maxFps, this.pausedUntil) - performance.now();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.tick();
    }, Math.max(0, due, delay));
  }

  private tick(): void {
    const { latest, size } = this;
    if (this.closed || !latest || !size || (!this.dirty && !this.keyFrame)) return;
    const now = performance.now();
    if (this.configuring || this.encoder.busy() || now < this.pausedUntil) {
      this.schedule(RETRY_DELAY_MS);
      return;
    }
    const keyFrame = this.keyFrame || now - this.lastKeyAt >= KEY_FRAME_INTERVAL_MS;
    this.dirty = false;
    this.keyFrame = false;
    this.lastSentAt = now;
    if (keyFrame) this.lastKeyAt = now;
    try {
      this.encoder.encode(this.scale(latest, size, Math.round(now * 1000)), keyFrame);
    } catch (error) {
      this.fail(error);
    }
  }

  private async deliver(data: Uint8Array, keyFrame: boolean): Promise<void> {
    if (this.closed) return;
    const congested = await this.output.frame(keyFrame, data).catch(() => false);
    if (congested) this.pausedUntil = performance.now() + CONGESTION_PAUSE_MS;
  }
}
