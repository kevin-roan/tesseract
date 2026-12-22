import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import type { TerminalClientMessage, TerminalServerMessage } from "@tesseract/protocol";
import { InfoStrip, KeyBar, Overlay, StatusBadge, type ConnectionState } from "./lib/components";
import {
  API_PATHS,
  APPLICATION_CURSOR_SEQUENCES,
  FRAGMENT_KEYS,
  HOST_MESSAGES,
  HOST_STRIP_LABELS,
  KEY_BAR,
  MESSAGES,
  TERMINAL_OPTIONS,
  TERMINAL_SEQUENCES,
  TERMINAL_THEME,
  TOUCH_SCROLL_OPTIONS,
  type KeyId,
} from "./lib/config";
import { requireElement, trackVisualViewport } from "./lib/dom";
import { takeFragment } from "./lib/fragment";
import { exposeHostApi, hasHost, postToHost } from "./lib/host";
import { loadHostTerminal } from "./lib/host-terminal";
import { withCtrl } from "./lib/keys";
import { webSocketUrl } from "./lib/socket";
import { TouchScroll } from "./lib/touch-scroll";

const fragment = takeFragment();
const sessionId = fragment.get(FRAGMENT_KEYS.session);
const firstTicket = fragment.get(FRAGMENT_KEYS.ticket);

const stage = requireElement("[data-stage]");
const status = new StatusBadge(requireElement("[data-status]"));
const title = requireElement("[data-title]");
const overlay = new Overlay(requireElement("[data-overlay]"));
const hostStrip = document.body.dataset.origin === "host" ? new InfoStrip(requireElement("[data-host-strip]")) : null;
hostStrip?.set(HOST_STRIP_LABELS.shell);

const term = new Terminal({ ...TERMINAL_OPTIONS, theme: TERMINAL_THEME });
const fit = new FitAddon();
term.loadAddon(fit);
term.open(stage);

let socket: WebSocket | null = null;
const pending: TerminalClientMessage[] = [];

function setState(state: ConnectionState, text: string, extra: Record<string, unknown> = {}): void {
  status.set(state, text);
  postToHost({ type: HOST_MESSAGES.terminalState, state, ...extra });
}

function send(message: TerminalClientMessage): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  else if (message.type === "input") pending.push(message);
}

function refit(): void {
  if (stage.clientWidth > 0 && stage.clientHeight > 0) fit.fit();
}

function requestReconnect(): void {
  if (!hasHost()) {
    overlay.show(MESSAGES.reconnectFromApp);
    return;
  }
  overlay.hide();
  setState("connecting", MESSAGES.connecting);
  postToHost({ type: HOST_MESSAGES.terminalNeedTicket, session: sessionId });
}

function connect(ticket: string): void {
  if (!sessionId) return;
  socket?.close();
  overlay.hide();
  setState("connecting", MESSAGES.connecting);
  const ws = new WebSocket(webSocketUrl(API_PATHS.terminalStream(sessionId), ticket));
  let exited = false;
  socket = ws;

  ws.addEventListener("open", () => {
    term.reset();
    setState("connected", MESSAGES.connected);
    refit();
    send({ type: "resize", cols: term.cols, rows: term.rows });
    for (const message of pending.splice(0)) send(message);
    term.focus();
  });

  ws.addEventListener("message", (event: MessageEvent<unknown>) => {
    if (typeof event.data !== "string") return;
    const message = JSON.parse(event.data) as TerminalServerMessage;
    if (message.type === "output") term.write(message.data);
    else if (message.type === "exit") {
      exited = true;
      setState("exited", MESSAGES.exited, { code: message.code });
      overlay.show(`${MESSAGES.exited}${message.code === null ? "" : ` (exit code ${message.code})`}`);
    }
  });

  ws.addEventListener("close", () => {
    if (socket !== ws || exited) return;
    socket = null;
    setState("disconnected", MESSAGES.disconnected);
    overlay.show(MESSAGES.disconnected, { label: MESSAGES.reconnect, run: requestReconnect });
  });
}

async function showHostDetails(session: string, ticket: string): Promise<void> {
  if (!hostStrip) return;
  const { hostId, terminal } = await loadHostTerminal(session, ticket);
  hostStrip.set(HOST_STRIP_LABELS[terminal?.kind ?? "shell"], [hostId, terminal?.cwd]);
}

function pressKey(key: KeyId): void {
  if (key === "ctrl") return;
  const sequence = (term.modes.applicationCursorKeysMode ? APPLICATION_CURSOR_SEQUENCES[key] : undefined) ?? TERMINAL_SEQUENCES[key];
  send({ type: "input", data: keyBar.consume("ctrl") ? withCtrl(sequence) : sequence });
  term.focus();
}

const keyBar = new KeyBar(requireElement("[data-keys]"), KEY_BAR, pressKey);

term.onData((data) => send({ type: "input", data: keyBar.consume("ctrl") ? withCtrl(data) : data }));
term.onResize(({ cols, rows }) => send({ type: "resize", cols, rows }));
term.onTitleChange((text) => {
  title.textContent = text;
});

/**
 * Full-screen programs (Claude Code, vim, less) switch to the alternate screen, which has no scrollback,
 * and scroll themselves from mouse-wheel input. A finger makes no wheel events, so a vertical swipe is
 * turned into wheel steps xterm encodes for the program (mouse report, or arrow keys without mouse mode).
 */
function takesWheel(): boolean {
  return term.buffer.active.type === "alternate" || term.modes.mouseTrackingMode !== "none";
}

function rowHeight(): number {
  return (screen?.clientHeight || stage.clientHeight) / Math.max(1, term.rows);
}

function sendWheel(rows: number): void {
  for (let step = 0; step < Math.abs(rows); step += 1) {
    screen?.dispatchEvent(
      new WheelEvent("wheel", {
        deltaY: Math.sign(rows) * rowHeight(),
        deltaMode: WheelEvent.DOM_DELTA_PIXEL,
        clientX: touchPoint.x,
        clientY: touchPoint.y,
        bubbles: true,
        cancelable: true,
      }),
    );
  }
}

const screen = stage.querySelector<HTMLElement>(".xterm-screen");
let touchPoint = { x: 0, y: 0 };
let flingFrame = 0;

/** xterm 6 does not scroll its own scrollback from touch, so swipes drive it here too. */
const touchScroll = new TouchScroll(TOUCH_SCROLL_OPTIONS, rowHeight, (rows) => {
  if (takesWheel()) sendWheel(rows);
  else term.scrollLines(rows);
});

function stopTouchScroll(): void {
  cancelAnimationFrame(flingFrame);
  touchScroll.cancel();
}

function fling(previous: number): void {
  flingFrame = requestAnimationFrame((now) => {
    if (!takesWheel() && touchScroll.step(Math.max(0, now - previous))) fling(now);
  });
}

stage.addEventListener(
  "touchstart",
  (event) => {
    stopTouchScroll();
    const touch = event.touches[0];
    const onScrollbar = event.target instanceof Element && event.target.closest(".scrollbar") !== null;
    if (event.touches.length === 1 && touch && !onScrollbar) touchScroll.down(touch.clientY, event.timeStamp);
  },
  { capture: true, passive: true },
);

stage.addEventListener(
  "touchmove",
  (event) => {
    const touch = event.touches[0];
    if (event.touches.length !== 1 || !touch) return;
    touchPoint = { x: touch.clientX, y: touch.clientY };
    if (!touchScroll.move(touch.clientY, event.timeStamp)) return;
    if (event.cancelable) event.preventDefault();
    event.stopPropagation();
  },
  { capture: true, passive: false },
);

stage.addEventListener(
  "touchend",
  (event) => {
    if (touchScroll.up(event.timeStamp) && !takesWheel()) fling(performance.now());
  },
  { capture: true, passive: true },
);
stage.addEventListener("touchcancel", stopTouchScroll, { capture: true, passive: true });

/** Keeps the scrollbar on screen while there is scrollback: a phone has no hover to reveal it. */
function syncScrollbar(): void {
  stage.toggleAttribute("data-scrollable", term.buffer.active.baseY > 0);
}

term.onWriteParsed(syncScrollbar);
term.onResize(syncScrollbar);
term.buffer.onBufferChange(syncScrollbar);

new ResizeObserver(refit).observe(stage);
window.addEventListener("orientationchange", () => setTimeout(refit, 150));
stage.addEventListener("click", () => term.focus());

exposeHostApi({ reconnect: connect });
trackVisualViewport(refit);
refit();

if (!sessionId) {
  setState("error", MESSAGES.missingSession);
  overlay.show(MESSAGES.missingSession);
} else if (!firstTicket) {
  setState("error", MESSAGES.missingTicket);
  overlay.show(MESSAGES.missingTicket);
} else {
  void showHostDetails(sessionId, firstTicket).finally(() => connect(firstTicket));
}
