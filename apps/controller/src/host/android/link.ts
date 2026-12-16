import type { Socket } from "node:net";
import {
  ANDROID_LINK_REPLACED_CLOSE_CODE,
  AndroidLinkSandboxMessageSchema,
  LIMITS,
  parseJsonWith,
  restPaths,
  TICKET_PARAM,
  TicketSchema,
  wsPaths,
  type AndroidLinkHostMessage,
  type AndroidLinkInfo,
  type EmulatorInfo,
  type SharedEmulator,
} from "@tesseract/protocol";
import { errorMessage } from "../../core/errors";
import type { Logger } from "../../core/logger";
import type { AndroidLinkConfig } from "../state";
import { connectTo, type Endpoint } from "./pipe";

export type LinkTarget = {
  hostId: string;
  version: string;
  emulator: () => EmulatorInfo;
  /** Where the emulator's adbd is reached (the isolated emulator's unix socket, or its TCP port). */
  adbd: () => Endpoint;
  /** Why the current emulator must not be linked (not isolated), or null. */
  refusal: () => string | null;
  /** Other host emulators shared with the sandbox (empty unless `TESSERACT_ANDROID_SHARE_EMULATORS` is on). */
  shared: () => SharedEmulator[];
  /** A shared emulator's adbd, or null when that serial is not shared now. */
  sharedAdbd: (serial: string) => Endpoint | null;
  /** Starts the host emulator for a sandbox `start` request; resolves once it was launched (or already runs). */
  start: () => Promise<void>;
};

export type LinkOptions = {
  reconnectMinMs?: number;
  reconnectMaxMs?: number;
  /** Pause reading adbd while the stream socket has this much unsent. */
  streamHighWaterBytes?: number;
  maxStreams?: number;
  /** `open` requests accepted per second. */
  openRatePerSec?: number;
  /** A stream whose adbd socket has this much unsent is closed. */
  tcpHighWaterBytes?: number;
};

const TICKET_TIMEOUT_MS = 10_000;
const DRAIN_POLL_MS = 10;
const DEFAULT_HIGH_WATER_BYTES = 1024 * 1024;
const DEFAULT_TCP_HIGH_WATER_BYTES = 4 * 1024 * 1024;
const DEFAULT_MAX_STREAMS = 32;
const DEFAULT_OPEN_RATE_PER_SEC = 20;
const RATE_WINDOW_MS = 1_000;
const NORMAL_CLOSURE = 1000;

/** Where a link dials: a sandbox set with `POST /v1/android/link`, or the direct-access controller found on this computer. */
export type LinkSource = { local: false; config: AndroidLinkConfig } | { local: true; discover: LocalLinkDiscovery };

/** The direct-access controller on this computer (URL and token), or null while none runs. */
export type LocalLinkDiscovery = () => AndroidLinkConfig | null;

/** Retries of an automatic local link look for the controller at least this often. */
const LOCAL_RETRY_MAX_MS = 5_000;

export const LINK_MESSAGES = {
  noLocalController: "The workspace controller on this computer is not running",
  notRunning: "The emulator is not running",
  notShared: "That emulator is not shared by the host",
  replaced: "Replaced by a newer link to this sandbox",
  closed: "The sandbox closed the link",
  tooManyStreams: "Too many adb streams are open",
  tooFast: "adb streams are opened too fast",
  emulatorError: "The host emulator reported an error",
} as const;

export const trimSlash = (url: string) => url.replace(/\/+$/, "");
export const toWs = (url: string) => url.replace(/^http/, "ws");

/** The sandbox URL without userinfo, for logs. */
export function redactUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (!parsed.username && !parsed.password) return url;
    parsed.username = "";
    parsed.password = "";
    return trimSlash(parsed.href);
  } catch {
    return "(invalid URL)";
  }
}

/** What the sandbox learns about the emulator: host-side error details (paths, log lines) stay on the host. */
export function linkEmulatorView(emulator: EmulatorInfo): EmulatorInfo {
  return { ...emulator, error: emulator.error ? LINK_MESSAGES.emulatorError : null };
}

export function withoutTicket(message: string, ticket: string): string {
  return message.replaceAll(encodeURIComponent(ticket), "***").replaceAll(ticket, "***");
}

export function sourceOf(config: AndroidLinkConfig | null): LinkSource | null {
  return config ? { local: false, config: { sandboxUrl: trimSlash(config.sandboxUrl), token: config.token } } : null;
}

/** The config a dial uses now: a local source asks for the controller again each time (it may have moved). */
export function resolveSource(source: LinkSource): AndroidLinkConfig | null {
  if (!source.local) return source.config;
  let found: AndroidLinkConfig | null;
  try {
    found = source.discover();
  } catch {
    found = null;
  }
  return found ? { sandboxUrl: trimSlash(found.sandboxUrl), token: found.token } : null;
}

export function retryDelay(source: LinkSource | null, attempt: number, minMs: number, maxMs: number): number {
  const cap = source?.local ? Math.min(maxMs, LOCAL_RETRY_MAX_MS) : maxMs;
  return Math.min(minMs * 2 ** attempt, cap);
}

/** A one-time ticket from the sandbox controller (`POST /v1/auth/ticket` with the link token). */
export async function requestTicket(config: AndroidLinkConfig, timeoutMs = TICKET_TIMEOUT_MS): Promise<string> {
  const response = await fetch(`${config.sandboxUrl}${restPaths.authTicket()}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.token}` },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Ticket request failed (HTTP ${response.status})${await errorDetail(response)}`);
  return TicketSchema.parse(await response.json()).ticket;
}

/** `: <message>` of a controller error body, else its first 200 characters. */
export async function errorDetail(response: Response): Promise<string> {
  const body = await response.text().catch(() => "");
  let detail = body.slice(0, 200);
  try {
    detail = (JSON.parse(body) as { error?: { message?: string } }).error?.message ?? detail;
  } catch {}
  return detail ? `: ${detail}` : "";
}

type Stream = { ws: WebSocket; tcp: Socket };

/**
 * The host side of the Android link: one WebSocket to the sandbox controller, plus one
 * WebSocket per adb stream piped to the emulator's adbd. The host always dials out.
 */
export class AndroidLink {
  private source: LinkSource | null = null;
  private config: AndroidLinkConfig | null = null;
  private socket: WebSocket | null = null;
  private connected = false;
  private lastError: string | null = null;
  private attempt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private generation = 0;
  private readonly streams = new Set<Stream>();
  private pendingStreams = 0;
  private readonly opens: number[] = [];
  private readonly reconnectMinMs: number;
  private readonly reconnectMaxMs: number;
  private readonly highWater: number;
  private readonly tcpHighWater: number;
  private readonly maxStreams: number;
  private readonly openRate: number;

  constructor(
    private readonly target: LinkTarget,
    private readonly logger: Logger,
    options: LinkOptions = {},
  ) {
    this.reconnectMinMs = options.reconnectMinMs ?? LIMITS.androidLinkReconnectMinMs;
    this.reconnectMaxMs = options.reconnectMaxMs ?? LIMITS.androidLinkReconnectMaxMs;
    this.highWater = options.streamHighWaterBytes ?? DEFAULT_HIGH_WATER_BYTES;
    this.tcpHighWater = options.tcpHighWaterBytes ?? DEFAULT_TCP_HIGH_WATER_BYTES;
    this.maxStreams = options.maxStreams ?? DEFAULT_MAX_STREAMS;
    this.openRate = options.openRatePerSec ?? DEFAULT_OPEN_RATE_PER_SEC;
  }

  info(): AndroidLinkInfo {
    return { configured: this.source !== null, sandboxUrl: this.config?.sandboxUrl ?? null, connected: this.connected, lastError: this.lastError, local: this.source?.local ?? false };
  }

  get local(): boolean {
    return this.source?.local ?? false;
  }

  get streamCount(): number {
    return this.streams.size;
  }

  /** Replaces the link with a sandbox (null clears it) and dials at once. */
  configure(config: AndroidLinkConfig | null): void {
    this.use(sourceOf(config));
  }

  /** Links to the direct-access controller on this computer, looking for it again on every retry. */
  configureLocal(discover: LocalLinkDiscovery): void {
    this.use({ local: true, discover });
  }

  private use(source: LinkSource | null): void {
    this.close();
    this.source = source;
    this.config = source && !source.local ? source.config : null;
    this.lastError = null;
    this.attempt = 0;
    if (this.source) void this.dial(this.generation);
  }

  /** Tells the sandbox about an emulator change. */
  emulatorChanged(emulator: EmulatorInfo): void {
    this.send({ type: "emulator", emulator: linkEmulatorView(emulator) });
  }

  /** Tells the sandbox which other host emulators it may reach. */
  sharedChanged(devices: SharedEmulator[]): void {
    this.send({ type: "devices", devices });
  }

  shutdown(): void {
    this.close();
    this.source = null;
    this.config = null;
  }

  private close(): void {
    this.generation += 1;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const socket = this.socket;
    this.socket = null;
    this.connected = false;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close(NORMAL_CLOSURE, "unlinked");
    for (const stream of this.streams) this.endStream(stream);
  }

  private async startForSandbox(requestId: string, generation: number): Promise<void> {
    let error: string | null = null;
    try {
      await this.target.start();
      this.logger.info("emulator started for the sandbox");
    } catch (failure) {
      error = failure instanceof Error ? failure.message : String(failure);
      this.logger.warn("emulator start for the sandbox failed", { error });
    }
    if (generation === this.generation) this.send({ type: "started", requestId, ok: error === null, error });
  }

  private send(message: AndroidLinkHostMessage): void {
    if (this.connected && this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private ticket(config: AndroidLinkConfig): Promise<string> {
    return requestTicket(config);
  }

  private async dial(generation: number): Promise<void> {
    const source = this.source;
    if (!source || generation !== this.generation) return;
    const config = resolveSource(source);
    this.config = config;
    if (!config) {
      this.retry(generation, LINK_MESSAGES.noLocalController);
      return;
    }
    let ticket: string;
    try {
      ticket = await this.ticket(config);
    } catch (error) {
      if (generation === this.generation) this.retry(generation, errorMessage(error));
      return;
    }
    if (generation !== this.generation) return;
    const url = `${toWs(config.sandboxUrl)}${wsPaths.androidLink()}?${TICKET_PARAM}=${encodeURIComponent(ticket)}`;
    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch (error) {
      this.retry(generation, withoutTicket(errorMessage(error), ticket));
      return;
    }
    this.socket = socket;
    let failure: string | null = null;
    socket.addEventListener("open", () => {
      if (generation !== this.generation) return;
      this.connected = true;
      this.lastError = null;
      this.attempt = 0;
      this.logger.info("android link connected", { sandbox: redactUrl(config.sandboxUrl) });
      this.send({ type: "hello", hostId: this.target.hostId, version: this.target.version, ...(source.local ? { local: true } : {}) });
      this.send({ type: "emulator", emulator: linkEmulatorView(this.target.emulator()) });
      this.send({ type: "devices", devices: this.target.shared() });
    });
    socket.addEventListener("message", (event) => {
      if (generation !== this.generation || typeof event.data !== "string") return;
      const parsed = parseJsonWith(AndroidLinkSandboxMessageSchema, event.data);
      if (!parsed.ok) return;
      const message = parsed.value;
      if (message.type === "ping") this.send({ type: "pong" });
      else if (message.type === "start") void this.startForSandbox(message.requestId, generation);
      else void this.openStream(config, message.streamId, message.device ?? null, generation);
    });
    socket.addEventListener("error", () => {
      failure ??= "Could not reach the sandbox link";
    });
    socket.addEventListener("close", (event) => {
      if (generation !== this.generation) return;
      this.socket = null;
      const wasConnected = this.connected;
      this.connected = false;
      for (const stream of this.streams) this.endStream(stream);
      if (event.code === ANDROID_LINK_REPLACED_CLOSE_CODE) {
        this.lastError = LINK_MESSAGES.replaced;
        this.logger.warn("android link replaced by a newer one", { sandbox: redactUrl(config.sandboxUrl) });
        return;
      }
      const reason = event.reason || failure || (wasConnected ? LINK_MESSAGES.closed : `Link closed (${event.code})`);
      this.retry(generation, reason);
    });
  }

  private retry(generation: number, message: string): void {
    if (generation !== this.generation || !this.source) return;
    const repeated = this.lastError === message;
    this.lastError = message;
    const delay = retryDelay(this.source, this.attempt, this.reconnectMinMs, this.reconnectMaxMs);
    this.attempt += 1;
    this.logger[repeated ? "debug" : "warn"]("android link down; retrying", { error: message, delayMs: delay });
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.dial(generation);
    }, delay);
  }

  private refuse(streamId: string, message: string): void {
    this.send({ type: "refuse", streamId, message });
  }

  /** Null when another stream may open now; counts this one against the per-second budget. */
  private admit(): string | null {
    if (this.streams.size + this.pendingStreams >= this.maxStreams) return LINK_MESSAGES.tooManyStreams;
    const now = Date.now();
    while (this.opens.length && (this.opens[0] ?? 0) <= now - RATE_WINDOW_MS) this.opens.shift();
    if (this.opens.length >= this.openRate) return LINK_MESSAGES.tooFast;
    this.opens.push(now);
    return null;
  }

  /** `device`: a shared emulator's host serial; null for the host emulator. */
  private async openStream(config: AndroidLinkConfig, streamId: string, device: string | null, generation: number): Promise<void> {
    let adbd: Endpoint | null;
    if (device === null) {
      if (this.target.emulator().state !== "running") {
        this.refuse(streamId, LINK_MESSAGES.notRunning);
        return;
      }
      const refusal = this.target.refusal();
      if (refusal) {
        this.refuse(streamId, refusal);
        return;
      }
      adbd = this.target.adbd();
    } else {
      adbd = this.target.sharedAdbd(device);
      if (!adbd) {
        this.refuse(streamId, LINK_MESSAGES.notShared);
        return;
      }
    }
    const refusal = this.admit();
    if (refusal) {
      this.refuse(streamId, refusal);
      return;
    }
    this.pendingStreams += 1;
    try {
      await this.connectStream(config, streamId, adbd, generation);
    } finally {
      this.pendingStreams -= 1;
    }
  }

  private async connectStream(config: AndroidLinkConfig, streamId: string, adbd: Endpoint, generation: number): Promise<void> {
    let tcp: Socket;
    try {
      tcp = await new Promise<Socket>((resolve, reject) => {
        const socket = connectTo(adbd);
        socket.pause();
        socket.once("connect", () => {
          socket.off("error", reject);
          resolve(socket);
        });
        socket.once("error", reject);
      });
    } catch (error) {
      this.refuse(streamId, `Could not reach the emulator's adbd: ${errorMessage(error)}`);
      return;
    }
    let ticket: string;
    try {
      ticket = await this.ticket(config);
    } catch (error) {
      tcp.destroy();
      this.refuse(streamId, errorMessage(error));
      return;
    }
    if (generation !== this.generation || tcp.destroyed) {
      tcp.destroy();
      return;
    }
    const url = `${toWs(config.sandboxUrl)}${wsPaths.androidLinkStream(streamId)}?${TICKET_PARAM}=${encodeURIComponent(ticket)}`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch (error) {
      tcp.destroy();
      this.refuse(streamId, withoutTicket(errorMessage(error), ticket));
      return;
    }
    ws.binaryType = "arraybuffer";
    const stream = { ws, tcp };
    this.streams.add(stream);

    ws.addEventListener("open", () => tcp.resume());
    ws.addEventListener("message", (event) => {
      if (typeof event.data === "string" || !this.streams.has(stream)) return;
      tcp.write(new Uint8Array(event.data as ArrayBuffer));
      if (tcp.writableLength > this.tcpHighWater) {
        this.logger.warn("android link stream closed: adbd is not reading", { streamId });
        this.endStream(stream);
      }
    });
    ws.addEventListener("close", () => this.endStream(stream));
    ws.addEventListener("error", () => this.endStream(stream));
    tcp.on("data", (chunk: Buffer) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      ws.send(chunk);
      if (ws.bufferedAmount > this.highWater) this.waitForDrain(stream);
    });
    tcp.on("close", () => this.endStream(stream));
  }

  private waitForDrain(stream: Stream): void {
    stream.tcp.pause();
    const check = () => {
      if (!this.streams.has(stream)) return;
      if (stream.ws.bufferedAmount <= this.highWater / 2) stream.tcp.resume();
      else setTimeout(check, DRAIN_POLL_MS);
    };
    setTimeout(check, DRAIN_POLL_MS);
  }

  private endStream(stream: Stream): void {
    if (!this.streams.delete(stream)) return;
    stream.tcp.destroy();
    if (stream.ws.readyState < WebSocket.CLOSING) stream.ws.close(NORMAL_CLOSURE, "closed");
  }
}
