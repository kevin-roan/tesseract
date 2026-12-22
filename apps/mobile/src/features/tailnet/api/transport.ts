import type { FetchLike, SocketCloseEvent, SocketConstructor, SocketLike, SocketMessageEvent } from "@tesseract/client";

import { createLogger } from "@/lib/logger";

import { claimOverTailnet, closeTailnetForward, peekTailnetUrl, resolveTailnetUrl } from "../services/tailnet";

const log = createLogger("transport");

const pathOf = (url: string): string => url.replace(/^[a-z]+:\/\/[^/]+/i, "").replace(/[?#].*$/, "");

const CONNECTING = 0;
const CLOSING = 2;
const CLOSED = 3;
const ABNORMAL_CLOSURE = 1006;
const NORMAL_CLOSURE = 1000;

const nativeWebSocket = (): SocketConstructor => (globalThis as unknown as { WebSocket: SocketConstructor }).WebSocket;

const nativeFetch: FetchLike = (url, init) => (globalThis as unknown as { fetch: FetchLike }).fetch(url, init);

const IDEMPOTENT_METHODS = new Set(["GET", "HEAD"]);

/**
 * A loopback forward can die while the node still reports `running` (the app was suspended, the network changed).
 * The cached port then refuses every request and nothing rebuilds it, so a failed request drops its forward: the next
 * attempt opens a fresh one. Reads are retried once right away; writes are not, as one may have reached the computer.
 */
export const tailnetFetch: FetchLike = async (url, init) => {
  const cached = peekTailnetUrl(url);
  if (cached === null) return nativeFetch(await resolveTailnetUrl(url), init);
  try {
    return await nativeFetch(cached, init);
  } catch (error) {
    if (init.signal.aborted || cached === url) throw error;
    log.warn("request over cached forward failed", { method: init.method, path: pathOf(url), error });
    if (peekTailnetUrl(url) === cached) await closeTailnetForward(url);
    if (!IDEMPOTENT_METHODS.has(init.method.toUpperCase())) throw error;
    return nativeFetch(await resolveTailnetUrl(url), init);
  }
};

function abortError(): Error {
  const error = new Error("Aborted");
  error.name = "AbortError";
  return error;
}

/**
 * A `FetchLike` for the tailnet claim only: the node posts `{ mode: "tailnet" }` to the URL's host and port itself
 * (the request body is fixed natively), so no other app on the phone can claim through a loopback forward.
 */
export const tailnetClaimFetch: FetchLike = (url, init) =>
  new Promise((resolve, reject) => {
    if (init.signal.aborted) {
      reject(abortError());
      return;
    }
    const onAbort = () => reject(abortError());
    init.signal.addEventListener("abort", onAbort);
    claimOverTailnet(url)
      .then(({ status, body }) =>
        resolve({
          ok: status >= 200 && status < 300,
          status,
          statusText: "",
          headers: { get: () => null },
          text: async () => body,
          arrayBuffer: async () => new TextEncoder().encode(body).buffer as ArrayBuffer,
        }),
      )
      .catch(reject)
      .finally(() => init.signal.removeEventListener("abort", onAbort));
  });

class DeferredSocket implements SocketLike {
  onopen: SocketLike["onopen"] = null;
  onmessage: SocketLike["onmessage"] = null;
  onerror: SocketLike["onerror"] = null;
  onclose: SocketLike["onclose"] = null;
  private socket: SocketLike | null = null;
  private state = CONNECTING;
  private pendingClose: { code?: number; reason?: string } | null = null;

  constructor(url: string, Impl: SocketConstructor) {
    resolveTailnetUrl(url).then(
      (resolved) => this.open(resolved, Impl),
      (error: unknown) => {
        log.warn("socket forward failed", { path: pathOf(url), error });
        this.fail(error);
      },
    );
  }

  get readyState(): number {
    return this.socket ? this.socket.readyState : this.state;
  }

  send(data: string): void {
    if (!this.socket) throw new Error("WebSocket is not open");
    this.socket.send(data);
  }

  close(code?: number, reason?: string): void {
    if (this.socket) {
      this.socket.close(code, reason);
      return;
    }
    this.pendingClose = { code, reason };
    this.state = CLOSING;
  }

  private open(url: string, Impl: SocketConstructor): void {
    if (this.pendingClose) {
      this.state = CLOSED;
      this.onclose?.({ code: this.pendingClose.code ?? NORMAL_CLOSURE, reason: this.pendingClose.reason ?? "" });
      return;
    }
    let socket: SocketLike;
    try {
      socket = new Impl(url);
    } catch (error) {
      this.fail(error);
      return;
    }
    socket.onopen = (event: unknown) => this.onopen?.(event);
    socket.onmessage = (event: SocketMessageEvent) => this.onmessage?.(event);
    socket.onerror = (event: unknown) => this.onerror?.(event);
    socket.onclose = (event: SocketCloseEvent) => this.onclose?.(event);
    this.socket = socket;
  }

  private fail(error: unknown): void {
    this.state = CLOSED;
    this.onerror?.(error);
    this.onclose?.({ code: ABNORMAL_CLOSURE, reason: error instanceof Error ? error.message : String(error) });
  }
}

export const TailnetWebSocket = function TailnetWebSocket(url: string): SocketLike {
  const Impl = nativeWebSocket();
  const resolved = peekTailnetUrl(url);
  return resolved !== null ? new Impl(resolved) : new DeferredSocket(url, Impl);
} as unknown as SocketConstructor;

export const tailnetTransport = { fetch: tailnetFetch, WebSocket: TailnetWebSocket };
