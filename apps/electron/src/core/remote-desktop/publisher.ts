import { isIPv4 as isIpv4 } from "node:net";
import { DesktopDaemonMessageSchema, parseJsonWith, restPaths, wsPaths, type DesktopDaemonMessage, type DesktopPublisherInfo, type DesktopPublisherMessage } from "@tesseract/protocol";
import { REPLACED_CLOSE_CODE, RECONNECT_FACTOR, RECONNECT_MAX_MS, RECONNECT_MIN_MS, SILENCE_TIMEOUT_MS, TICKET_TIMEOUT_MS } from "./constants";

export interface PublisherEndpoint {
  /** The pairing's URL. */
  url: string;
  token: string;
}

export interface PublisherSocket {
  readonly bufferedAmount: number;
  binaryType: string;
  onopen: ((event: never) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: ((event: never) => void) | null;
  send(data: string | Uint8Array<ArrayBuffer>): void;
  close(): void;
}

export interface PublisherDeps {
  info(): Promise<DesktopPublisherInfo>;
  /** Where the daemon may listen, tried in order (`publisherUrls`); asked for every attempt, addresses change. */
  urls(pairingUrl: string): string[];
  onMessage(message: Exclude<DesktopDaemonMessage, { type: "ping" }>): void;
  onState(state: "idle" | "connecting" | "connected" | "replaced"): void;
  /** The socket closed: every grant and stream is void. */
  onDisconnect(): void;
  onError?(message: string): void;
  fetch?: typeof fetch;
  connect?(url: string): PublisherSocket;
}

export function backoffMs(attempt: number): number {
  return Math.min(RECONNECT_MAX_MS, RECONNECT_MIN_MS * RECONNECT_FACTOR ** attempt);
}

export function socketUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "").replace(/^http/, "ws")}${path}`;
}

/**
 * The daemon accepts only a publisher that reaches its bind address directly. The pairing URL is that address unless
 * `tailscale serve` fronts the daemon; then it listens on one of this computer's tailnet addresses or on loopback.
 */
export function publisherUrls(pairingUrl: string, port: number, localAddresses: readonly string[]): string[] {
  try {
    const { protocol, hostname, origin } = new URL(pairingUrl);
    if (protocol === "http:" && isIpv4(hostname)) return [origin];
  } catch {
    return [];
  }
  return [...localAddresses.filter(isTailnetIpv4), "127.0.0.1"].map((address) => `http://${address}:${port}`);
}

/** 100.64.0.0/10, the addresses Tailscale assigns. */
function isTailnetIpv4(address: string): boolean {
  const [first, second] = address.split(".").map(Number);
  return isIpv4(address) && first === 100 && second !== undefined && second >= 64 && second <= 127;
}

/** Keeps one publisher socket to this computer's host shell while an endpoint is set. */
export class DesktopPublisher {
  private endpoint: PublisherEndpoint | null = null;
  private socket: PublisherSocket | null = null;
  private open = false;
  private attempt = 0;
  /** Bumped on every endpoint change, so an older connection attempt gives up. */
  private generation = 0;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private silence: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly deps: PublisherDeps) {}

  setEndpoint(endpoint: PublisherEndpoint | null): void {
    if (JSON.stringify(endpoint) === JSON.stringify(this.endpoint)) return;
    this.endpoint = endpoint;
    this.generation++;
    this.attempt = 0;
    this.drop();
    if (endpoint) void this.connect();
    else this.deps.onState("idle");
  }

  connected(): boolean {
    return this.open;
  }

  send(message: DesktopPublisherMessage): void {
    if (this.open) this.socket?.send(JSON.stringify(message));
  }

  sendBinary(data: Uint8Array): void {
    if (this.open) this.socket?.send(data as Uint8Array<ArrayBuffer>);
  }

  bufferedAmount(): number {
    return this.socket?.bufferedAmount ?? 0;
  }

  private async connect(): Promise<void> {
    const endpoint = this.endpoint;
    const generation = this.generation;
    if (!endpoint) return;
    this.deps.onState("connecting");
    try {
      const [info, { url, ticket }] = await Promise.all([this.deps.info(), this.firstTicket(endpoint)]);
      if (generation !== this.generation) return;
      this.attach((this.deps.connect ?? defaultConnect)(socketUrl(url, wsPaths.desktopPublish({ ticket }))), info);
    } catch (error) {
      if (generation !== this.generation) return;
      this.deps.onError?.(error instanceof Error ? error.message : String(error));
      this.scheduleRetry();
    }
  }

  private async firstTicket(endpoint: PublisherEndpoint): Promise<{ url: string; ticket: string }> {
    let failure: unknown = new Error("the host shell has no address");
    for (const url of this.deps.urls(endpoint.url)) {
      try {
        return { url, ticket: await this.ticket(url, endpoint.token) };
      } catch (error) {
        failure = error;
      }
    }
    throw failure;
  }

  private async ticket(url: string, token: string): Promise<string> {
    const response = await (this.deps.fetch ?? fetch)(`${url.replace(/\/+$/, "")}${restPaths.desktopPublisherTicket()}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      redirect: "error",
      signal: AbortSignal.timeout(TICKET_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`the host shell refused a publisher ticket (HTTP ${response.status})`);
    const body = (await response.json()) as { ticket?: unknown } | null;
    if (typeof body?.ticket !== "string" || !body.ticket) throw new Error("the host shell sent no publisher ticket");
    return body.ticket;
  }

  private attach(socket: PublisherSocket, info: DesktopPublisherInfo): void {
    socket.binaryType = "arraybuffer";
    this.socket = socket;
    this.watchSilence();
    const current = () => this.socket === socket;
    socket.onopen = () => {
      if (!current()) return;
      this.open = true;
      this.attempt = 0;
      this.send({ type: "hello", info });
      this.deps.onState("connected");
    };
    socket.onmessage = (event) => {
      if (!current() || typeof event.data !== "string") return;
      this.watchSilence();
      const parsed = parseJsonWith(DesktopDaemonMessageSchema, event.data);
      if (!parsed.ok) return;
      if (parsed.value.type === "ping") this.send({ type: "pong" });
      else this.deps.onMessage(parsed.value);
    };
    socket.onerror = () => undefined;
    socket.onclose = (event) => {
      if (!current()) return;
      this.drop();
      if (event.code === REPLACED_CLOSE_CODE) this.deps.onState("replaced");
      else this.scheduleRetry();
    };
  }

  private watchSilence(): void {
    if (this.silence) clearTimeout(this.silence);
    this.silence = setTimeout(() => {
      this.drop();
      this.scheduleRetry();
    }, SILENCE_TIMEOUT_MS);
    this.silence.unref?.();
  }

  private drop(): void {
    if (this.retry) clearTimeout(this.retry);
    if (this.silence) clearTimeout(this.silence);
    this.retry = null;
    this.silence = null;
    const socket = this.socket;
    const wasOpen = this.open;
    this.socket = null;
    this.open = false;
    socket?.close();
    if (wasOpen) this.deps.onDisconnect();
  }

  private scheduleRetry(): void {
    if (!this.endpoint) return;
    this.deps.onState("connecting");
    this.retry = setTimeout(() => {
      this.retry = null;
      void this.connect();
    }, backoffMs(this.attempt++));
    this.retry.unref?.();
  }
}

function defaultConnect(url: string): PublisherSocket {
  return new WebSocket(url) as unknown as PublisherSocket;
}
