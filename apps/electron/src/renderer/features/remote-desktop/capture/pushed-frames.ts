import type { FrameSource } from "./frames";

/** Pictures the main process grabbed, as video frames. Only the newest one is decoded. */
export class PushedFrames implements FrameSource {
  private pending: Uint8Array | null = null;
  private decoding = false;
  private stopped = false;
  private onFrame: ((frame: VideoFrame) => void) | null = null;
  private finish: (() => void) | null = null;
  private fail: ((error: unknown) => void) | null = null;

  push(jpeg: Uint8Array): void {
    this.pending = jpeg;
    void this.decode();
  }

  read(onFrame: (frame: VideoFrame) => void): Promise<void> {
    this.onFrame = onFrame;
    return new Promise((resolve, reject) => {
      this.finish = resolve;
      this.fail = reject;
      void this.decode();
    });
  }

  stop(): void {
    this.stopped = true;
    this.pending = null;
    this.finish?.();
  }

  private async decode(): Promise<void> {
    if (this.decoding || !this.onFrame) return;
    this.decoding = true;
    try {
      while (this.pending && !this.stopped) {
        const jpeg = this.pending;
        this.pending = null;
        const bitmap = await createImageBitmap(new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }));
        const frame = new VideoFrame(bitmap, { timestamp: Math.round(performance.now() * 1000) });
        bitmap.close();
        if (this.stopped) frame.close();
        else this.onFrame(frame);
      }
    } catch (error) {
      this.fail?.(error);
    } finally {
      this.decoding = false;
    }
  }
}
