import type { BrowserWindow, WebContents } from "electron";
import type { DesktopCodec } from "@tesseract/protocol";
import type { CaptureCommand, CaptureStart } from "../../shared/contracts/remoteDesktop";
import { createCaptureWindow, loadCaptureWindow, sendCaptureCommand } from "../windows/remote-desktop-windows";

const READY_TIMEOUT_MS = 10_000;
const IDLE_CLOSE_MS = 30_000;

export interface DesktopCaptureDeps {
  onCodecs(codecs: DesktopCodec[]): void;
  /** The capture window died with these streams running. */
  onCrash(streamIds: number[]): void;
}

/** Owns the hidden capture window: opens it on demand, queues commands until it listens, closes it when idle. */
export class DesktopCapture {
  private window: BrowserWindow | null = null;
  private ready = false;
  private readonly queued: CaptureCommand[] = [];
  private readonly streams = new Set<number>();
  private waiters: (() => void)[] = [];
  private idle: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly deps: DesktopCaptureDeps) {}

  owns(sender: WebContents): boolean {
    return this.window !== null && !this.window.isDestroyed() && this.window.webContents === sender;
  }

  prepare(): Promise<void> {
    this.open();
    this.closeWhenIdle();
    if (this.ready) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, READY_TIMEOUT_MS);
      this.waiters.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  start(request: CaptureStart): void {
    this.streams.add(request.streamId);
    this.open();
    this.keepOpen();
    this.send({ type: "start", ...request });
  }

  stop(streamId: number): void {
    if (!this.streams.delete(streamId)) return;
    this.send({ type: "stop", streamId });
    this.closeWhenIdle();
  }

  /** The window ended the stream by itself. */
  ended(streamId: number): void {
    this.streams.delete(streamId);
    this.closeWhenIdle();
  }

  send(command: CaptureCommand): void {
    if (!this.window) return;
    if (this.ready) {
      sendCaptureCommand(this.window, command);
      return;
    }
    // Pictures are large and only the newest counts.
    const older = command.type === "image" ? this.queued.findIndex((entry) => entry.type === "image" && entry.streamId === command.streamId) : -1;
    if (older !== -1) this.queued.splice(older, 1);
    this.queued.push(command);
  }

  markReady(codecs: DesktopCodec[]): void {
    this.ready = true;
    this.deps.onCodecs(codecs);
    for (const command of this.queued.splice(0)) this.send(command);
    this.settle();
  }

  close(): void {
    this.keepOpen();
    const window = this.window;
    this.forget();
    this.streams.clear();
    if (window && !window.isDestroyed()) window.destroy();
  }

  private open(): void {
    if (this.window) return;
    const window = createCaptureWindow();
    this.window = window;
    const lost = () => {
      if (this.window !== window) return;
      const streams = [...this.streams];
      this.close();
      if (streams.length > 0) this.deps.onCrash(streams);
    };
    window.on("closed", lost);
    window.webContents.on("render-process-gone", lost);
    loadCaptureWindow(window).catch(lost);
  }

  private forget(): void {
    this.window = null;
    this.ready = false;
    this.queued.length = 0;
    this.settle();
  }

  private settle(): void {
    const waiting = this.waiters;
    this.waiters = [];
    waiting.forEach((done) => done());
  }

  private keepOpen(): void {
    if (this.idle) clearTimeout(this.idle);
    this.idle = null;
  }

  private closeWhenIdle(): void {
    this.keepOpen();
    if (this.streams.size === 0) this.idle = setTimeout(() => this.close(), IDLE_CLOSE_MS);
  }
}
