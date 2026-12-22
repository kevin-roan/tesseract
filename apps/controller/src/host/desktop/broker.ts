import { randomBytes } from "node:crypto";
import {
  DESKTOP_BINARY_HEADER_BYTES,
  DESKTOP_FRAME_FLAGS,
  DESKTOP_LIMITS,
  DesktopPublisherMessageSchema,
  DesktopViewerMessageSchema,
  parseJsonWith,
  type DesktopAuditEntry,
  type DesktopCodec,
  type DesktopDaemonMessage,
  type DesktopInputEvent,
  type DesktopPublisherInfo,
  type DesktopPublisherMessage,
  type DesktopSource,
  type DesktopStatus,
  type DesktopViewerInfo,
  type DesktopViewServerMessage,
  type DesktopViewState,
} from "@tesseract/protocol";
import type { Logger } from "../../core/logger";
import { fanOutFrame, resyncViewer, type FrameCache, type ScreenSink } from "../screen-sync";
import type { DesktopAudit } from "./audit";

export type DesktopPublisherSocket = {
  send: (message: DesktopDaemonMessage) => void;
  close: (code: number, reason: string) => void;
};

export type DesktopViewerSocket = ScreenSink & {
  send: (message: DesktopViewServerMessage) => void;
  close: (code: number, reason: string) => void;
};

/** What a viewer socket asked for in its query. */
export type DesktopViewRequest = { sourceId: string; codec?: DesktopCodec; maxSize?: number; maxFps?: number; control: boolean };

/** Who opened a viewer socket: the session's credential (device token, or `host`) and its TCP peer. */
export type DesktopViewerIdentity = { deviceId: string; deviceName: string; address: string | null };

/** The socket side of an attached publisher or viewer: feed it messages, tell it when the socket closed. */
export type DesktopConnection = {
  message: (data: string | Buffer) => void;
  /** The socket's send buffer emptied. */
  drained: () => void;
  close: () => void;
};

export type HostDesktopOptions = {
  now?: () => number;
  approvalTimeoutMs?: number;
  sessionTtlMs?: number;
  /** How long `GET /v1/desktop` waits for a fresh source list. */
  statusWaitMs?: number;
  pingIntervalMs?: number;
  /** The publisher is dropped when it sent nothing (not even `pong`) for this long. */
  publisherTimeoutMs?: number;
};

type Size = { width: number; height: number };

type Viewer = {
  id: string;
  socket: DesktopViewerSocket;
  info: DesktopViewerInfo;
  request: DesktopViewRequest;
  state: DesktopViewState;
  approved: boolean;
  control: boolean;
  controlPending: boolean;
  stream: Stream | null;
  synced: boolean;
  /** Approval timeout while waiting, then the session's end. */
  timer: ReturnType<typeof setTimeout> | null;
  controlTimer: ReturnType<typeof setTimeout> | null;
  tokens: number;
  refilledAt: number;
  throttled: boolean;
  rejectedAt: number;
};

type Stream = {
  id: number;
  sourceId: string;
  codec: DesktopCodec;
  maxSize: number;
  maxFps: number;
  bitRate: number;
  fps: number;
  size: Size | null;
  cache: FrameCache;
  viewers: Map<DesktopViewerSocket, Viewer>;
  keyFrameAskedAt: number;
  keyFrameTimer: ReturnType<typeof setTimeout> | null;
  congestedAt: number;
  tunedAt: number;
};

type Publisher = {
  socket: DesktopPublisherSocket;
  info: DesktopPublisherInfo | null;
  sources: DesktopSource[];
  thumbnails: Map<string, Buffer>;
  pendingThumbnail: string | null;
  lastSeen: number;
  timer: ReturnType<typeof setInterval>;
  waiters: Set<() => void>;
};

type ReadyPublisher = Publisher & { info: DesktopPublisherInfo };

const NORMAL_CLOSURE = 1000;
const GOING_AWAY = 1001;
const TRY_AGAIN_LATER = 1013;
const REPLACED = 4000;
const DEFAULT_STATUS_WAIT_MS = 1_500;
const DEFAULT_PING_INTERVAL_MS = 15_000;
const DEFAULT_PUBLISHER_TIMEOUT_MS = 45_000;
const KEY_FRAME_INTERVAL_MS = 1_000;
const REJECTED_AUDIT_INTERVAL_MS = 1_000;
const TUNE_DOWN_INTERVAL_MS = 2_000;
const TUNE_UP_AFTER_MS = 10_000;
const TUNE_UP_INTERVAL_MS = 5_000;
const TUNE_DOWN_FACTOR = 0.7;
const TUNE_UP_FACTOR = 1.15;
const TUNE_MIN_FPS = 5;
const VIEWER_ID_BYTES = 12;
const MAX_STREAM_ID = 255;

export const DESKTOP_MESSAGES = {
  offline: "The desktop app is not connected; waiting for it",
  sharingOff: "Screen sharing is turned off in the desktop app",
  notRunning: "The desktop app is not running or not connected",
  timeout: "The desktop user did not answer in time",
  denied: "The desktop user declined",
  revoked: "The desktop user ended this session",
  stopped: "The desktop user stopped sharing",
  unpaired: "This device is no longer paired with the computer",
  controlTimeout: "The desktop user did not answer the control request",
  expired: "The viewing session expired; open it again",
  sourceGone: "The window or screen is no longer shared",
  streamError: "Capturing the screen failed on the desktop",
  tooManyViewers: `At most ${DESKTOP_LIMITS.maxViewers} viewers can watch this computer at once`,
  tooManyStreams: `At most ${DESKTOP_LIMITS.maxStreams} screens or windows can be shared at once`,
  shuttingDown: "The host shell is stopping",
} as const;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value)));

function chooseCodec(requested: DesktopCodec | undefined, supported: readonly DesktopCodec[]): DesktopCodec {
  if (requested && supported.includes(requested)) return requested;
  return supported.includes("jpeg") ? "jpeg" : (supported[0] ?? "jpeg");
}

function fallbackSource(id: string, size: Size): DesktopSource {
  return { id, kind: id.startsWith("window:") ? "window" : "screen", name: id, appName: null, width: size.width, height: size.height, primary: false, thumbnail: false };
}

/**
 * The daemon side of remote desktop: one publisher (the desktop app), many viewers (`/ui/desktop` sockets).
 * The publisher decides every approval; the daemon relays requests and decisions, shares one capture stream per
 * source and codec between its viewers, and forwards input only from viewers the publisher granted control.
 */
export class HostDesktop {
  private publisher: Publisher | null = null;
  private readonly viewers = new Map<string, Viewer>();
  private readonly streams = new Map<number, Stream>();
  private nextStreamId = 0;
  private readonly now: () => number;
  private readonly approvalTimeoutMs: number;
  private readonly sessionTtlMs: number;
  private readonly statusWaitMs: number;
  private readonly pingIntervalMs: number;
  private readonly publisherTimeoutMs: number;

  constructor(
    private readonly audit: DesktopAudit,
    private readonly logger: Logger,
    options: HostDesktopOptions = {},
  ) {
    this.now = options.now ?? Date.now;
    this.approvalTimeoutMs = options.approvalTimeoutMs ?? DESKTOP_LIMITS.approvalTimeoutMs;
    this.sessionTtlMs = options.sessionTtlMs ?? DESKTOP_LIMITS.sessionTtlMs;
    this.statusWaitMs = options.statusWaitMs ?? DEFAULT_STATUS_WAIT_MS;
    this.pingIntervalMs = options.pingIntervalMs ?? DEFAULT_PING_INTERVAL_MS;
    this.publisherTimeoutMs = options.publisherTimeoutMs ?? DEFAULT_PUBLISHER_TIMEOUT_MS;
  }

  get viewerCount(): number {
    return this.viewers.size;
  }

  get streamCount(): number {
    return this.streams.size;
  }

  auditLog(): DesktopAuditEntry[] {
    return this.audit.list();
  }

  thumbnail(sourceId: string): Buffer | null {
    return this.publisher?.thumbnails.get(sourceId) ?? null;
  }

  /** Asks the publisher for its sources (with thumbnails) and answers with them, or with the cached list after `statusWaitMs`. */
  async status(): Promise<DesktopStatus> {
    const ready = this.ready();
    if (ready) await this.refreshSources(ready);
    const publisher = this.ready();
    const info = publisher?.info ?? null;
    const available = info !== null && info.policy !== "off";
    return {
      available,
      reason: available ? null : info ? DESKTOP_MESSAGES.sharingOff : DESKTOP_MESSAGES.notRunning,
      publisher: info,
      sources: publisher?.sources ?? [],
      activeViewers: this.viewers.size,
    };
  }

  attachPublisher(socket: DesktopPublisherSocket): DesktopConnection {
    const previous = this.publisher;
    if (previous) {
      this.dropPublisher(previous, "replaced by a newer connection");
      previous.socket.close(REPLACED, "replaced by a newer desktop app connection");
    }
    const publisher: Publisher = {
      socket,
      info: null,
      sources: [],
      thumbnails: new Map(),
      pendingThumbnail: null,
      lastSeen: this.now(),
      waiters: new Set(),
      timer: setInterval(() => this.ping(publisher), this.pingIntervalMs),
    };
    publisher.timer.unref?.();
    this.publisher = publisher;
    return {
      message: (data) => this.publisherMessage(publisher, data),
      drained: () => undefined,
      close: () => this.dropPublisher(publisher, "disconnected"),
    };
  }

  attachViewer(socket: DesktopViewerSocket, identity: DesktopViewerIdentity, request: DesktopViewRequest): DesktopConnection {
    if (this.viewers.size >= DESKTOP_LIMITS.maxViewers) {
      socket.send({ type: "error", message: DESKTOP_MESSAGES.tooManyViewers });
      socket.close(TRY_AGAIN_LATER, "too many viewers");
      return { message: () => undefined, drained: () => undefined, close: () => undefined };
    }
    const id = `dv_${randomBytes(VIEWER_ID_BYTES).toString("base64url")}`;
    const viewer: Viewer = {
      id,
      socket,
      info: { viewerId: id, ...identity },
      request: { ...request },
      state: "connecting",
      approved: false,
      control: false,
      controlPending: false,
      stream: null,
      synced: false,
      timer: null,
      controlTimer: null,
      tokens: DESKTOP_LIMITS.maxInputPerSecond,
      refilledAt: this.now(),
      throttled: false,
      rejectedAt: Number.NEGATIVE_INFINITY,
    };
    this.viewers.set(id, viewer);
    this.sendState(viewer, "connecting");
    this.requestApproval(viewer);
    return {
      message: (data) => {
        if (typeof data === "string") this.viewerMessage(viewer, data);
      },
      drained: () => {
        if (viewer.stream && !viewer.synced) this.askKeyFrame(viewer.stream);
      },
      close: () => this.leave(viewer),
    };
  }

  /** The device's token was revoked: its viewers end at once. */
  endDevice(deviceId: string): void {
    for (const viewer of [...this.viewers.values()]) if (viewer.info.deviceId === deviceId) this.finish(viewer, "ended", DESKTOP_MESSAGES.unpaired);
  }

  shutdown(): void {
    for (const viewer of [...this.viewers.values()]) this.end(viewer, "ended", DESKTOP_MESSAGES.shuttingDown, GOING_AWAY);
    const publisher = this.publisher;
    if (publisher) {
      this.dropPublisher(publisher, "host shell stopping");
      publisher.socket.close(GOING_AWAY, "host shell stopping");
    }
  }

  private ready(): ReadyPublisher | null {
    const publisher = this.publisher;
    return publisher?.info ? (publisher as ReadyPublisher) : null;
  }

  private record(event: DesktopAuditEntry["event"], viewer: Viewer | null, detail: string | null = null, sourceId: string | null = viewer?.request.sourceId ?? null): void {
    this.audit.record({
      event,
      viewerId: viewer?.id ?? null,
      deviceId: viewer?.info.deviceId ?? null,
      deviceName: viewer?.info.deviceName ?? null,
      sourceId,
      address: viewer?.info.address ?? null,
      detail,
    });
  }

  private refreshSources(publisher: ReadyPublisher): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        publisher.waiters.delete(done);
        resolve();
      };
      const timer = setTimeout(done, this.statusWaitMs);
      publisher.waiters.add(done);
      if (publisher.waiters.size === 1) publisher.socket.send({ type: "list-sources", thumbnails: true });
    });
  }

  private ping(publisher: Publisher): void {
    if (this.publisher !== publisher) return;
    if (this.now() - publisher.lastSeen > this.publisherTimeoutMs) {
      this.logger.warn("desktop publisher stopped answering; dropping it");
      this.dropPublisher(publisher, "timed out");
      publisher.socket.close(GOING_AWAY, "publisher timed out");
      return;
    }
    publisher.socket.send({ type: "ping" });
  }

  /** Viewers stay connected and wait (`offline`); they are asked for again when a publisher says `hello`. */
  private dropPublisher(publisher: Publisher, reason: string): void {
    if (this.publisher !== publisher) return;
    this.publisher = null;
    clearInterval(publisher.timer);
    for (const done of [...publisher.waiters]) done();
    publisher.thumbnails.clear();
    this.clearStreams();
    if (publisher.info) {
      this.record("publisher-disconnected", null, reason, null);
      this.logger.info("desktop publisher disconnected", { reason, viewers: this.viewers.size });
    }
    for (const viewer of this.viewers.values()) {
      this.clearTimer(viewer);
      viewer.stream = null;
      viewer.synced = false;
      viewer.approved = false;
      viewer.control = false;
      viewer.controlPending = false;
      this.sendState(viewer, "offline", DESKTOP_MESSAGES.offline);
    }
  }

  private publisherMessage(publisher: Publisher, data: string | Buffer): void {
    if (this.publisher !== publisher) return;
    publisher.lastSeen = this.now();
    if (typeof data !== "string") {
      this.publisherBinary(publisher, data);
      return;
    }
    const parsed = parseJsonWith(DesktopPublisherMessageSchema, data);
    if (!parsed.ok) {
      this.logger.debug("ignored an invalid desktop publisher message", { error: parsed.error.message });
      return;
    }
    const message = parsed.value;
    if (message.type === "hello") {
      this.hello(publisher, message.info);
      return;
    }
    const ready = this.ready();
    if (!ready || message.type === "pong") return;
    this.handlePublisher(ready, message);
  }

  private hello(publisher: Publisher, info: DesktopPublisherInfo): void {
    const first = publisher.info === null;
    publisher.info = info;
    if (!first) {
      this.updateInfo(info);
      return;
    }
    this.record("publisher-connected", null, `${info.deviceName} (${info.platform}, ${info.appVersion}, policy ${info.policy})`, null);
    this.logger.info("desktop publisher connected", { platform: info.platform, version: info.appVersion, policy: info.policy });
    publisher.socket.send({ type: "list-sources", thumbnails: true });
    for (const viewer of this.viewers.values()) this.requestApproval(viewer);
  }

  private handlePublisher(publisher: ReadyPublisher, message: Exclude<DesktopPublisherMessage, { type: "hello" | "pong" }>): void {
    switch (message.type) {
      case "info":
        publisher.info = message.info;
        this.updateInfo(message.info);
        return;
      case "sources": {
        publisher.sources = message.sources;
        const ids = new Set(message.sources.map((source) => source.id));
        for (const id of publisher.thumbnails.keys()) if (!ids.has(id)) publisher.thumbnails.delete(id);
        for (const done of [...publisher.waiters]) done();
        return;
      }
      case "thumbnail":
        publisher.pendingThumbnail = message.sourceId;
        return;
      case "decision":
        this.decide(message.viewerId, message.view, message.control, message.message);
        return;
      case "stream":
        this.streamStarted(publisher, message.streamId, { width: message.width, height: message.height });
        return;
      case "stream-ended":
        this.streamEnded(message.streamId, message.reason, message.message);
        return;
      case "stop-all":
        this.record("stop-all", null, null, null);
        this.clearStreams();
        for (const viewer of [...this.viewers.values()]) this.end(viewer, "ended", DESKTOP_MESSAGES.stopped, NORMAL_CLOSURE, false);
        return;
    }
  }

  private updateInfo(info: DesktopPublisherInfo): void {
    if (info.policy !== "off") return;
    for (const viewer of [...this.viewers.values()]) {
      if (viewer.state !== "offline") this.finish(viewer, viewer.approved ? "ended" : "denied", DESKTOP_MESSAGES.sharingOff);
    }
  }

  private publisherBinary(publisher: Publisher, data: Buffer): void {
    const thumbnailOf = publisher.pendingThumbnail;
    if (thumbnailOf !== null) {
      publisher.pendingThumbnail = null;
      if (data.length > 0 && data.length <= DESKTOP_LIMITS.maxThumbnailBytes) publisher.thumbnails.set(thumbnailOf, Buffer.from(data));
      return;
    }
    if (data.length <= DESKTOP_BINARY_HEADER_BYTES || data.length > DESKTOP_LIMITS.maxFrameBytes + DESKTOP_BINARY_HEADER_BYTES) return;
    const stream = this.streams.get(data[0] ?? -1);
    if (!stream || !stream.size || stream.viewers.size === 0) return;
    const flags = data[1] ?? 0;
    const h264 = stream.codec === "h264";
    const frame = {
      data: data.subarray(DESKTOP_BINARY_HEADER_BYTES),
      config: h264 && (flags & DESKTOP_FRAME_FLAGS.config) !== 0,
      keyFrame: !h264 || (flags & DESKTOP_FRAME_FLAGS.keyFrame) !== 0,
    };
    fanOutFrame(stream.cache, h264, stream.viewers, frame);
    if (frame.config) return;
    let fellBehind = false;
    let waiting = false;
    for (const viewer of stream.viewers.values()) {
      if (viewer.synced) continue;
      if (viewer.socket.bufferedAmount() > DESKTOP_LIMITS.backpressureBytes) fellBehind = true;
      else waiting = true;
    }
    if (fellBehind) this.congested(stream);
    else this.recover(stream);
    if (waiting && !frame.keyFrame) this.askKeyFrame(stream);
  }

  private requestApproval(viewer: Viewer): void {
    const publisher = this.ready();
    if (!publisher) {
      this.sendState(viewer, "offline", DESKTOP_MESSAGES.offline);
      return;
    }
    if (publisher.info.policy === "off") {
      this.record("view-denied", viewer, "sharing is off");
      this.end(viewer, "denied", DESKTOP_MESSAGES.sharingOff);
      return;
    }
    viewer.controlPending = viewer.request.control;
    this.sendState(viewer, "waiting");
    publisher.socket.send({ type: "request", viewer: viewer.info, sourceId: viewer.request.sourceId, control: viewer.request.control });
    this.record("view-requested", viewer);
    if (viewer.request.control) this.record("control-requested", viewer);
    this.clearTimer(viewer);
    viewer.timer = setTimeout(() => {
      viewer.timer = null;
      if (this.viewers.get(viewer.id) !== viewer || viewer.approved) return;
      this.record("view-denied", viewer, "no answer");
      this.end(viewer, "denied", DESKTOP_MESSAGES.timeout);
    }, this.approvalTimeoutMs);
  }

  private decide(viewerId: string, view: boolean, control: boolean, message: string | null): void {
    const viewer = this.viewers.get(viewerId);
    const publisher = this.ready();
    if (!viewer || !publisher || viewer.state === "offline") return;
    if (!view) {
      this.record("view-denied", viewer, viewer.approved ? "revoked" : message);
      this.end(viewer, viewer.approved ? "ended" : "denied", message ?? (viewer.approved ? DESKTOP_MESSAGES.revoked : DESKTOP_MESSAGES.denied));
      return;
    }
    if (!viewer.approved) this.record("view-granted", viewer);
    if (control && !viewer.control) this.record("control-granted", viewer);
    else if (!control && viewer.control) this.record("control-revoked", viewer, message);
    else if (!control && viewer.controlPending) this.record("control-denied", viewer, message);
    viewer.control = control;
    viewer.controlPending = false;
    viewer.request.control = control;
    this.clearControlTimer(viewer);
    if (viewer.approved) {
      this.sendState(viewer, viewer.state, message);
      return;
    }
    viewer.approved = true;
    this.clearTimer(viewer);
    if (publisher.info.policy === "ask") viewer.timer = setTimeout(() => this.finish(viewer, "ended", DESKTOP_MESSAGES.expired), this.sessionTtlMs);
    this.join(publisher, viewer);
  }

  private join(publisher: ReadyPublisher, viewer: Viewer): void {
    const codec = chooseCodec(viewer.request.codec, publisher.info.capabilities.codecs);
    let stream = [...this.streams.values()].find((entry) => entry.sourceId === viewer.request.sourceId && entry.codec === codec);
    if (!stream) {
      const id = this.freeStreamId();
      if (id === null || this.streams.size >= DESKTOP_LIMITS.maxStreams) {
        this.end(viewer, "error", DESKTOP_MESSAGES.tooManyStreams, TRY_AGAIN_LATER);
        return;
      }
      const maxFps = viewer.request.maxFps ?? DESKTOP_LIMITS.defaultFps;
      stream = {
        id,
        sourceId: viewer.request.sourceId,
        codec,
        maxSize: viewer.request.maxSize ?? DESKTOP_LIMITS.defaultMaxSize,
        maxFps,
        bitRate: DESKTOP_LIMITS.defaultBitRate,
        fps: maxFps,
        size: null,
        cache: { config: null, gop: [], gopBytes: 0 },
        viewers: new Map(),
        keyFrameAskedAt: Number.NEGATIVE_INFINITY,
        keyFrameTimer: null,
        congestedAt: Number.NEGATIVE_INFINITY,
        tunedAt: Number.NEGATIVE_INFINITY,
      };
      this.streams.set(id, stream);
      publisher.socket.send({ type: "start-stream", streamId: id, sourceId: stream.sourceId, codec, maxSize: stream.maxSize, maxFps, bitRate: stream.bitRate });
    }
    stream.viewers.set(viewer.socket, viewer);
    viewer.stream = stream;
    viewer.synced = false;
    if (!stream.size) {
      this.sendState(viewer, "connecting");
      return;
    }
    viewer.socket.send(this.meta(publisher, stream, stream.size));
    this.sendState(viewer, "streaming");
    resyncViewer(stream.cache, codec === "h264", viewer.socket, viewer);
    if (!viewer.synced) this.askKeyFrame(stream);
  }

  /** Ids go round, so late messages about a stopped stream never reach the one that follows it. */
  private freeStreamId(): number | null {
    for (let step = 0; step <= MAX_STREAM_ID; step++) {
      const id = (this.nextStreamId + step) % (MAX_STREAM_ID + 1);
      if (this.streams.has(id)) continue;
      this.nextStreamId = id + 1;
      return id;
    }
    return null;
  }

  private dropStream(stream: Stream): void {
    if (stream.keyFrameTimer) clearTimeout(stream.keyFrameTimer);
    stream.keyFrameTimer = null;
    this.streams.delete(stream.id);
  }

  private clearStreams(): void {
    for (const stream of [...this.streams.values()]) this.dropStream(stream);
  }

  private meta(publisher: ReadyPublisher, stream: Stream, size: Size): DesktopViewServerMessage {
    const source = publisher.sources.find((entry) => entry.id === stream.sourceId) ?? fallbackSource(stream.sourceId, size);
    const { capabilities } = publisher.info;
    return { type: "meta", source, codec: stream.codec, ...size, deviceName: publisher.info.deviceName, input: capabilities.input, inputReason: capabilities.inputReason };
  }

  private streamStarted(publisher: ReadyPublisher, streamId: number, size: Size): void {
    const stream = this.streams.get(streamId);
    if (!stream) return;
    const previous = stream.size;
    stream.size = size;
    if (!previous) {
      for (const viewer of stream.viewers.values()) {
        viewer.socket.send(this.meta(publisher, stream, size));
        this.sendState(viewer, "streaming");
      }
      return;
    }
    if (previous.width === size.width && previous.height === size.height) return;
    for (const viewer of stream.viewers.values()) viewer.socket.send({ type: "size", ...size });
  }

  private streamEnded(streamId: number, reason: "source-gone" | "stopped" | "error", message: string | null): void {
    const stream = this.streams.get(streamId);
    if (!stream) return;
    this.dropStream(stream);
    const state: DesktopViewState = reason === "error" ? "error" : "source-gone";
    const text = message ?? (reason === "error" ? DESKTOP_MESSAGES.streamError : DESKTOP_MESSAGES.sourceGone);
    for (const viewer of [...stream.viewers.values()]) {
      viewer.stream = null;
      this.finish(viewer, state, text);
    }
  }

  /** At most one request a second; one asked for sooner is sent when the second is over. */
  private askKeyFrame(stream: Stream): void {
    if (stream.keyFrameTimer) return;
    const now = this.now();
    const wait = stream.keyFrameAskedAt + KEY_FRAME_INTERVAL_MS - now;
    if (wait > 0) {
      stream.keyFrameTimer = setTimeout(() => {
        stream.keyFrameTimer = null;
        stream.keyFrameAskedAt = this.now();
        this.publisher?.socket.send({ type: "key-frame", streamId: stream.id });
      }, wait);
      return;
    }
    stream.keyFrameAskedAt = now;
    this.publisher?.socket.send({ type: "key-frame", streamId: stream.id });
  }

  private congested(stream: Stream): void {
    const now = this.now();
    stream.congestedAt = now;
    if (now - stream.tunedAt < TUNE_DOWN_INTERVAL_MS) return;
    this.tune(stream, clamp(stream.bitRate * TUNE_DOWN_FACTOR, DESKTOP_LIMITS.minBitRate, DESKTOP_LIMITS.maxBitRate), clamp(stream.fps * TUNE_DOWN_FACTOR, Math.min(TUNE_MIN_FPS, stream.maxFps), stream.maxFps));
  }

  private recover(stream: Stream): void {
    if (stream.bitRate >= DESKTOP_LIMITS.defaultBitRate && stream.fps >= stream.maxFps) return;
    const now = this.now();
    if (now - stream.congestedAt < TUNE_UP_AFTER_MS || now - stream.tunedAt < TUNE_UP_INTERVAL_MS) return;
    this.tune(stream, clamp(stream.bitRate * TUNE_UP_FACTOR, DESKTOP_LIMITS.minBitRate, DESKTOP_LIMITS.defaultBitRate), clamp(stream.fps * TUNE_UP_FACTOR + 1, DESKTOP_LIMITS.minFps, stream.maxFps));
  }

  private tune(stream: Stream, bitRate: number, maxFps: number): void {
    stream.tunedAt = this.now();
    if (bitRate === stream.bitRate && maxFps === stream.fps) return;
    stream.bitRate = bitRate;
    stream.fps = maxFps;
    this.publisher?.socket.send({ type: "tune", streamId: stream.id, bitRate, maxFps });
  }

  private viewerMessage(viewer: Viewer, text: string): void {
    if (this.viewers.get(viewer.id) !== viewer) return;
    const parsed = parseJsonWith(DesktopViewerMessageSchema, text);
    if (!parsed.ok) return;
    const message = parsed.value;
    const publisher = this.ready();
    switch (message.type) {
      case "input":
        this.input(viewer, message.event);
        return;
      case "request-control":
        if (!publisher || !viewer.approved || viewer.control || viewer.controlPending) return;
        viewer.controlPending = true;
        viewer.request.control = true;
        this.clearControlTimer(viewer);
        viewer.controlTimer = setTimeout(() => this.expireControlRequest(viewer), this.approvalTimeoutMs);
        publisher.socket.send({ type: "control-request", viewerId: viewer.id });
        this.record("control-requested", viewer);
        this.sendState(viewer, viewer.state);
        return;
      case "release-control":
        if (!viewer.control && !viewer.controlPending) return;
        viewer.control = false;
        viewer.controlPending = false;
        viewer.request.control = false;
        this.clearControlTimer(viewer);
        publisher?.socket.send({ type: "control-released", viewerId: viewer.id });
        this.record("control-released", viewer);
        this.sendState(viewer, viewer.state);
        return;
      case "key-frame":
        if (viewer.stream) this.askKeyFrame(viewer.stream);
        return;
    }
  }

  private expireControlRequest(viewer: Viewer): void {
    viewer.controlTimer = null;
    if (!viewer.controlPending) return;
    viewer.controlPending = false;
    viewer.request.control = false;
    this.record("control-denied", viewer, "no answer");
    this.publisher?.socket.send({ type: "control-released", viewerId: viewer.id });
    this.sendState(viewer, viewer.state, DESKTOP_MESSAGES.controlTimeout);
  }

  private input(viewer: Viewer, event: DesktopInputEvent): void {
    const publisher = this.ready();
    const stream = viewer.stream;
    if (!publisher || !stream || !viewer.control) {
      const now = this.now();
      if (now - viewer.rejectedAt >= REJECTED_AUDIT_INTERVAL_MS) {
        viewer.rejectedAt = now;
        this.record("input-rejected", viewer, viewer.control ? "not streaming" : "no control");
      }
      return;
    }
    if (!this.takeToken(viewer)) {
      if (!viewer.throttled) {
        viewer.throttled = true;
        this.record("input-throttled", viewer, `over ${DESKTOP_LIMITS.maxInputPerSecond} events per second`);
      }
      return;
    }
    if (viewer.tokens >= DESKTOP_LIMITS.maxInputPerSecond / 2) viewer.throttled = false;
    publisher.socket.send({ type: "input", viewerId: viewer.id, streamId: stream.id, sourceId: stream.sourceId, event });
  }

  private takeToken(viewer: Viewer): boolean {
    const now = this.now();
    const rate = DESKTOP_LIMITS.maxInputPerSecond;
    viewer.tokens = Math.min(rate, viewer.tokens + ((now - viewer.refilledAt) * rate) / 1000);
    viewer.refilledAt = now;
    if (viewer.tokens < 1) return false;
    viewer.tokens -= 1;
    return true;
  }

  private sendState(viewer: Viewer, state: DesktopViewState, message: string | null = null): void {
    viewer.state = state;
    viewer.socket.send({ type: "state", state, control: viewer.control, controlPending: viewer.controlPending, message });
  }

  private clearTimer(viewer: Viewer): void {
    if (viewer.timer) clearTimeout(viewer.timer);
    viewer.timer = null;
    this.clearControlTimer(viewer);
  }

  private clearControlTimer(viewer: Viewer): void {
    if (viewer.controlTimer) clearTimeout(viewer.controlTimer);
    viewer.controlTimer = null;
  }

  /** The viewer closed its socket. */
  private leave(viewer: Viewer): void {
    if (this.viewers.get(viewer.id) !== viewer) return;
    this.record("viewer-left", viewer);
    this.remove(viewer, true);
  }

  /** `end` for sessions that no decision or viewer ended: the reason goes to the audit log. */
  private finish(viewer: Viewer, state: DesktopViewState, message: string): void {
    this.record("viewer-left", viewer, message);
    this.end(viewer, state, message);
  }

  /** Sends the final state and closes the socket; the close handler's `leave` then finds nothing to do. */
  private end(viewer: Viewer, state: DesktopViewState, message: string, code = NORMAL_CLOSURE, notifyPublisher = true): void {
    if (this.viewers.get(viewer.id) !== viewer) return;
    viewer.control = false;
    viewer.controlPending = false;
    this.sendState(viewer, state, message);
    this.remove(viewer, notifyPublisher);
    viewer.socket.close(code, state);
  }

  private remove(viewer: Viewer, notifyPublisher: boolean): void {
    this.viewers.delete(viewer.id);
    this.clearTimer(viewer);
    const publisher = notifyPublisher ? this.ready() : null;
    const stream = viewer.stream;
    viewer.stream = null;
    if (stream) {
      stream.viewers.delete(viewer.socket);
      if (stream.viewers.size === 0 && this.streams.get(stream.id) === stream) {
        this.dropStream(stream);
        publisher?.socket.send({ type: "stop-stream", streamId: stream.id });
      }
    }
    if (!publisher || viewer.state === "offline") return;
    if (viewer.control || viewer.controlPending) publisher.socket.send({ type: "control-released", viewerId: viewer.id, leaving: true });
    publisher.socket.send({ type: "viewer-left", viewerId: viewer.id });
  }
}
