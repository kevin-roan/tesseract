import type { DesktopInputEvent, DesktopViewerMessage, DesktopViewServerMessage } from "@tesseract/protocol";
import { DESKTOP_POINTER_MODES, type DesktopPageState, type DesktopPointerMode } from "@tesseract/protocol/bridge";
import { DESKTOP_LIMITS, type DesktopButton, type DesktopCodec, type DesktopViewState } from "@tesseract/protocol/desktop";
import { StatusBadge } from "./lib/components";
import {
  API_PATHS,
  DEFAULT_DESKTOP_POINTER_MODE,
  DESKTOP_BADGE_STATES,
  DESKTOP_FINAL_STATES,
  DESKTOP_GESTURE_OPTIONS,
  DESKTOP_INPUT,
  DESKTOP_LABELS,
  DESKTOP_MODE_LABELS,
  DESKTOP_QUERY,
  DESKTOP_RECONNECT_DELAYS_MS,
  DESKTOP_STATE_LABELS,
  DESKTOP_STATS_INTERVAL_MS,
  DESKTOP_TRACKPAD_OPTIONS,
  DESKTOP_VIEW,
  FRAGMENT_KEYS,
  HOST_MESSAGES,
  MESSAGES,
  TEXT_INPUT_RESET_LENGTH,
  TEXT_INPUT_SENTINEL,
} from "./lib/config";
import { DesktopGestures, type DesktopGesture } from "./lib/desktop-gestures";
import { LatestPerFrame, StreamStats, WheelAccumulator, type DesktopCommand } from "./lib/desktop-input";
import { keyEventInput, textFieldInput } from "./lib/desktop-keys";
import { DesktopStage } from "./lib/desktop-stage";
import { applyImmersive, applyInsets, blockNativeTouch, keepFocus, requireElement, trackVisualViewport } from "./lib/dom";
import { takeFragment } from "./lib/fragment";
import { FrameCanvas } from "./lib/frame-canvas";
import { clamp, movePointer, pointerDelta, type Point } from "./lib/gestures";
import { canDecodeH264, H264Decoder } from "./lib/h264-decoder";
import { exposeHostApi, hasHost, postToHost } from "./lib/host";
import { webSocketUrl } from "./lib/socket";

const fragment = takeFragment();
const firstTicket = fragment.get(FRAGMENT_KEYS.ticket);
const source = fragment.get(FRAGMENT_KEYS.source);
const embedded = hasHost();
const h264Support = fragment.get(FRAGMENT_KEYS.codec) === "jpeg" ? Promise.resolve(false) : canDecodeH264();

const stageElement = requireElement("[data-stage]");
const canvas = requireElement<HTMLCanvasElement>("[data-screen]");
const status = new StatusBadge(requireElement("[data-status]"));
const title = requireElement("[data-title]");
const notice = requireElement("[data-notice]");
const viewOnlyBadge = requireElement("[data-view-only]");
const textInput = requireElement<HTMLTextAreaElement>("[data-text-input]");
const controlButton = requireElement<HTMLButtonElement>("[data-control]");
const modeButton = requireElement<HTMLButtonElement>("[data-mode]");
const keyboardButton = requireElement<HTMLButtonElement>("[data-keyboard]");
const zoomResetButton = requireElement<HTMLButtonElement>("[data-zoom-reset]");

const stats = new StreamStats(performance.now());
const screen = new FrameCanvas(stageElement, canvas, () => stats.draw());
const stage = new DesktopStage(stageElement, canvas, requireElement("[data-cursor]"), DESKTOP_VIEW);
const wheel = new WheelAccumulator();
const moves = new LatestPerFrame<Point>((point) => sendInput({ type: "move", ...point }), DESKTOP_INPUT.moveIntervalMs, (run) => requestAnimationFrame(run));
const gestures = new DesktopGestures("view", DESKTOP_GESTURE_OPTIONS, perform, (run, ms) => {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
});

let socket: WebSocket | null = null;
/** Outdates a `connect` still waiting for the codec check when another one starts. */
let connection = 0;
let decoder: H264Decoder | null = null;
let decoderFailed = false;
let latestFrame: VideoFrame | null = null;
let keyFrameRequestedAt = Number.NEGATIVE_INFINITY;
let attempts = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
let statsTimer: ReturnType<typeof setInterval> | undefined;
let wantsControl = fragment.get(FRAGMENT_KEYS.view) !== "1";
let pointerMode: DesktopPointerMode = DEFAULT_DESKTOP_POINTER_MODE;
let dragging = false;
let mouseButton: DesktopButton | null = null;
let previousText = TEXT_INPUT_SENTINEL;
let lastPosted = "";

let state: Omit<DesktopPageState, "state"> & { state: DesktopViewState } = {
  state: "connecting",
  control: false,
  controlPending: false,
  input: true,
  inputReason: null,
  message: null,
  sourceName: null,
  deviceName: null,
  width: null,
  height: null,
  stats: null,
};

const canInput = () => state.state === "streaming" && state.control && state.input;

function send(message: DesktopViewerMessage): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function sendInput(event: DesktopInputEvent): void {
  if (canInput()) send({ type: "input", event });
}

function update(changes: Partial<typeof state>): void {
  state = { ...state, ...changes };
  render();
  const message = { type: HOST_MESSAGES.desktopState, ...state } satisfies DesktopPageState & { type: string };
  const text = JSON.stringify(message);
  if (text === lastPosted) return;
  lastPosted = text;
  postToHost(message);
}

function render(): void {
  const streaming = state.state === "streaming";
  const allowed = canInput();
  const mode = allowed ? pointerMode : "view";
  if (mode !== gestures.currentMode) {
    releasePointer();
    gestures.setMode(mode);
  }
  stage.showCursor(allowed && pointerMode === "trackpad");
  if (!allowed && document.activeElement === textInput) textInput.blur();
  status.set(DESKTOP_BADGE_STATES[state.state], DESKTOP_STATE_LABELS[state.state]);
  title.textContent = [state.sourceName, state.deviceName].filter(Boolean).join(" · ") || DESKTOP_LABELS.title;
  notice.textContent = state.message ?? DESKTOP_STATE_LABELS[state.state];
  notice.hidden = streaming;
  viewOnlyBadge.hidden = !streaming || allowed;
  controlButton.disabled = !streaming || !state.input || state.controlPending;
  controlButton.title = state.inputReason ?? "";
  controlButton.setAttribute("aria-pressed", String(state.control));
  modeButton.disabled = !allowed;
  modeButton.textContent = DESKTOP_MODE_LABELS[pointerMode];
  keyboardButton.disabled = !allowed;
}

function releasePointer(): void {
  gestures.cancel();
  moves.clear();
  wheel.reset();
  dragging = false;
  mouseButton = null;
}

function closeDecoder(): void {
  decoder?.close();
  decoder = null;
  latestFrame?.close();
  latestFrame = null;
}

function requestKeyFrame(): void {
  const now = performance.now();
  if (now - keyFrameRequestedAt < DESKTOP_INPUT.keyFrameIntervalMs) return;
  keyFrameRequestedAt = now;
  send({ type: "key-frame" });
}

function showFrame(frame: VideoFrame): void {
  if (latestFrame) {
    latestFrame.close();
    stats.drop();
  } else {
    requestAnimationFrame(() => {
      const newest = latestFrame;
      latestFrame = null;
      if (newest) screen.drawFrame(newest);
    });
  }
  latestFrame = frame;
}

function openDecoder(codec: DesktopCodec): void {
  closeDecoder();
  if (codec !== "h264") return;
  decoder = new H264Decoder(showFrame, onDecoderError, () => {
    stats.drop();
    requestKeyFrame();
  });
  requestKeyFrame();
}

function onDecoderError(): void {
  decoderFailed = true;
  disconnect();
  scheduleReconnect();
}

function setStatsTimer(running: boolean): void {
  if (running === (statsTimer !== undefined)) return;
  clearInterval(statsTimer);
  statsTimer = undefined;
  if (!running) return;
  stats.take(performance.now());
  statsTimer = setInterval(() => update({ stats: stats.take(performance.now()) }), DESKTOP_STATS_INTERVAL_MS);
}

function disconnect(): void {
  connection += 1;
  clearTimeout(reconnectTimer);
  setStatsTimer(false);
  releasePointer();
  const previous = socket;
  socket = null;
  previous?.close();
  closeDecoder();
}

function fail(message: string): void {
  update({ state: "error", message, control: false, controlPending: false, stats: null });
}

/** Tickets are single-use: the app sends a fresh one through `window.tesseract.reconnect`. */
function scheduleReconnect(): void {
  if (!embedded) {
    fail(MESSAGES.reconnectFromApp);
    return;
  }
  const delay = DESKTOP_RECONNECT_DELAYS_MS[attempts];
  if (delay === undefined) {
    attempts = 0;
    fail(DESKTOP_LABELS.connectionLost);
    return;
  }
  attempts += 1;
  update({ state: "reconnecting", message: null, control: false, controlPending: false, stats: null });
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => postToHost({ type: HOST_MESSAGES.desktopNeedTicket }), delay);
}

function receive(message: DesktopViewServerMessage): void {
  if (message.type === "state") {
    const streaming = message.state === "streaming";
    if (streaming) {
      attempts = 0;
      // The desktop user refused or took back control: a reconnect must not ask again.
      if ((state.control || state.controlPending) && !message.control && !message.controlPending) wantsControl = false;
    }
    setStatsTimer(streaming);
    const { control, controlPending } = message;
    update({ state: message.state, message: message.message, control, controlPending, ...(streaming ? {} : { stats: null }) });
  } else if (message.type === "meta") {
    openDecoder(message.codec);
    screen.setScreenSize({ width: message.width, height: message.height });
    const { width, height, deviceName, input, inputReason } = message;
    update({ sourceName: message.source.name, width, height, deviceName, input, inputReason });
  } else if (message.type === "size") {
    screen.setScreenSize({ width: message.width, height: message.height });
    update({ width: message.width, height: message.height });
  } else {
    fail(message.message);
  }
}

function receiveFrame(frame: ArrayBuffer): void {
  stats.receive(frame.byteLength);
  if (decoder) decoder.push(frame);
  else if (screen.push(frame)) stats.drop();
}

function viewQuery(sourceId: string, codec: DesktopCodec): string {
  const params = new URLSearchParams({ [DESKTOP_QUERY.source]: sourceId, [DESKTOP_QUERY.codec]: codec, [DESKTOP_QUERY.control]: wantsControl ? "1" : "0" });
  const maxSize = fragment.get(FRAGMENT_KEYS.maxSize);
  const maxFps = fragment.get(FRAGMENT_KEYS.maxFps);
  if (maxSize) params.set(DESKTOP_QUERY.maxSize, maxSize);
  if (maxFps) params.set(DESKTOP_QUERY.maxFps, maxFps);
  return params.toString();
}

async function connect(ticket: string, sourceId: string): Promise<void> {
  disconnect();
  if (embedded && document.hidden) return;
  const current = connection;
  update({ state: "connecting", message: null, control: false, controlPending: false, stats: null });
  const h264 = await h264Support;
  if (current !== connection) return;
  const ws = new WebSocket(`${webSocketUrl(API_PATHS.desktopView, ticket)}&${viewQuery(sourceId, h264 && !decoderFailed ? "h264" : "jpeg")}`);
  ws.binaryType = "arraybuffer";
  socket = ws;
  ws.addEventListener("message", (event: MessageEvent<unknown>) => {
    if (socket !== ws) return;
    if (event.data instanceof ArrayBuffer) {
      receiveFrame(event.data);
      return;
    }
    if (typeof event.data !== "string") return;
    let message: DesktopViewServerMessage;
    try {
      message = JSON.parse(event.data) as DesktopViewServerMessage;
    } catch {
      return;
    }
    receive(message);
  });
  ws.addEventListener("close", () => {
    if (socket !== ws) return;
    disconnect();
    if (!DESKTOP_FINAL_STATES.has(state.state)) scheduleReconnect();
  });
}

function onVisibilityChange(): void {
  if (!embedded || !source || DESKTOP_FINAL_STATES.has(state.state)) return;
  disconnect();
  if (document.hidden) return;
  attempts = 0;
  scheduleReconnect();
}

/** Where a scroll lands. Two fingers rarely fit a narrow window, so on the black bars it goes to the nearest content. */
function scrollTarget(point: Point): Point | null {
  const inside = stage.toSource(point);
  if (inside) return inside;
  const edge = stage.toSource(point, true);
  const inset = DESKTOP_INPUT.scrollEdgeInset;
  return edge && { x: clamp(edge.x, inset, 1 - inset), y: clamp(edge.y, inset, 1 - inset) };
}

function scrollBy(point: Point | null, dx: number, dy: number): void {
  const at = point ? scrollTarget(point) : stage.cursorPosition;
  const notches = at && wheel.add(dx, dy);
  if (!at || !notches) return;
  moves.flush();
  sendInput({ type: "scroll", ...at, ...notches });
}

function click(at: Point | null, button: DesktopButton, count: number): void {
  if (!at) return;
  moves.flush();
  sendInput({ type: "click", button, count, ...at });
}

/** A direct touch, which also becomes where the trackpad cursor continues from. */
function touched(point: Point, clampToEdge = false): Point | null {
  const at = stage.toSource(point, clampToEdge);
  if (at) stage.setCursor(at);
  return at;
}

function dragTo(phase: "start" | "move" | "end", point: Point | null): void {
  if (phase === "start") {
    const at = point ? touched(point) : stage.cursorPosition;
    dragging = at !== null;
    if (!at) return;
    moves.flush();
    sendInput({ type: "button", action: "down", button: "left", ...at });
    return;
  }
  if (!dragging) return;
  const at = (point && touched(point, true)) ?? stage.cursorPosition;
  if (phase === "move") {
    moves.push(at);
    return;
  }
  dragging = false;
  moves.flush();
  sendInput({ type: "button", action: "up", button: "left", ...at });
}

function perform(gesture: DesktopGesture): void {
  switch (gesture.kind) {
    case "click":
      click(gesture.point ? touched(gesture.point) : stage.cursorPosition, gesture.button, gesture.count);
      break;
    case "long-press": {
      const at = touched(gesture.point);
      if (at) stage.showRing(gesture.point);
      click(at, "right", 1);
      break;
    }
    case "hold":
      if (stage.toSource(gesture.point)) stage.showRing(gesture.point);
      break;
    case "drag":
      dragTo(gesture.phase, gesture.point);
      break;
    case "cursor": {
      const delta = pointerDelta(gesture.dx, gesture.dy, gesture.dt, DESKTOP_TRACKPAD_OPTIONS.screenFraction, DESKTOP_TRACKPAD_OPTIONS);
      stage.setCursor(movePointer(stage.cursorPosition, delta, stage.content()), true);
      moves.push(stage.cursorPosition);
      break;
    }
    case "scroll":
      scrollBy(gesture.point, -gesture.dx / DESKTOP_INPUT.scrollPixelsPerNotch, -gesture.dy / DESKTOP_INPUT.scrollPixelsPerNotch);
      break;
    case "zoom":
      stage.zoom(gesture.factor, gesture.center, { x: gesture.dx, y: gesture.dy });
      break;
    case "pan":
      stage.pan(gesture.dx, gesture.dy);
      break;
  }
}

/** A real mouse (standalone browser, iPad) points directly in every mode. */
function onMouse(event: PointerEvent, point: Point): void {
  if (event.type === "pointermove") {
    const at = touched(point, mouseButton !== null);
    if (at) moves.push(at);
    return;
  }
  if (event.type === "pointerdown") {
    const at = touched(point);
    mouseButton = at ? (event.button === 2 ? "right" : event.button === 1 ? "middle" : "left") : null;
    if (!at || !mouseButton) return;
    moves.flush();
    sendInput({ type: "button", action: "down", button: mouseButton, ...at });
    return;
  }
  if (!mouseButton) return;
  moves.flush();
  sendInput({ type: "button", action: "up", button: mouseButton, ...(touched(point, true) ?? stage.cursorPosition) });
  mouseButton = null;
}

function onPointer(event: PointerEvent): void {
  event.preventDefault();
  const point = { x: event.clientX, y: event.clientY };
  if (event.type === "pointerdown") {
    wheel.reset();
    try {
      stageElement.setPointerCapture(event.pointerId);
    } catch {}
  }
  if (event.pointerType === "mouse" && canInput()) onMouse(event, point);
  else if (event.type === "pointerdown") gestures.down(event.pointerId, point, event.timeStamp);
  else if (event.type === "pointermove") gestures.move(event.pointerId, point, event.timeStamp);
  else if (event.type === "pointerup") gestures.up(event.pointerId, event.timeStamp);
  else gestures.cancel();
}

function onWheel(event: WheelEvent): void {
  event.preventDefault();
  const point = { x: event.clientX, y: event.clientY };
  if (event.ctrlKey) {
    stage.zoom(Math.exp(-event.deltaY * DESKTOP_VIEW.wheelZoomPerPixel), point, { x: 0, y: 0 });
    return;
  }
  if (!canInput()) {
    stage.pan(-event.deltaX, -event.deltaY);
    return;
  }
  const step = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? DESKTOP_INPUT.wheelPixelsPerNotch : DESKTOP_INPUT.wheelLinesPerNotch;
  scrollBy(point, event.deltaX / step, event.deltaY / step);
}

function resetTextInput(): void {
  textInput.value = TEXT_INPUT_SENTINEL;
  previousText = TEXT_INPUT_SENTINEL;
}

function setKeyboard(open: boolean): void {
  if (!open) {
    textInput.blur();
    return;
  }
  if (!canInput()) return;
  resetTextInput();
  textInput.focus();
}

function onTextInput(): void {
  const current = textInput.value;
  for (const event of textFieldInput(previousText, current, DESKTOP_LIMITS.maxTextLength)) sendInput(event);
  if (current.length === 0 || current.length > TEXT_INPUT_RESET_LENGTH) resetTextInput();
  else previousText = current;
}

function onKeyDown(event: KeyboardEvent): void {
  if (!canInput() || event.target instanceof HTMLButtonElement) return;
  const { key, code, ctrlKey, altKey, shiftKey, metaKey, isComposing } = event;
  const input = keyEventInput({ key, code, ctrlKey, altKey, shiftKey, metaKey, isComposing, altGraph: event.getModifierState("AltGraph") }, event.target === textInput);
  if (!input) return;
  event.preventDefault();
  moves.flush();
  sendInput(input);
}

function run(command: DesktopCommand): void {
  switch (command.kind) {
    case "request-control":
      wantsControl = true;
      send({ type: "request-control" });
      break;
    case "release-control":
      wantsControl = false;
      gestures.cancel();
      send({ type: "release-control" });
      break;
    case "pointer-mode":
      pointerMode = command.mode;
      render();
      break;
    case "keyboard":
      setKeyboard(command.open);
      break;
    case "key":
      sendInput({ type: "key", key: command.key, action: "press", modifiers: command.modifiers });
      break;
    case "text":
      for (const event of textFieldInput("", command.text, DESKTOP_LIMITS.maxTextLength)) sendInput(event);
      break;
    case "zoom-reset":
      stage.resetZoom();
      break;
  }
}

function bindBar(): void {
  requireElement("[data-bar]").hidden = embedded;
  for (const button of [controlButton, modeButton, keyboardButton, zoomResetButton]) keepFocus(button);
  controlButton.addEventListener("click", () => run({ kind: state.control ? "release-control" : "request-control" }));
  modeButton.addEventListener("click", () => {
    const next = DESKTOP_POINTER_MODES[(DESKTOP_POINTER_MODES.indexOf(pointerMode) + 1) % DESKTOP_POINTER_MODES.length];
    if (next) run({ kind: "pointer-mode", mode: next });
  });
  keyboardButton.addEventListener("click", () => run({ kind: "keyboard", open: document.activeElement !== textInput }));
  zoomResetButton.addEventListener("click", () => run({ kind: "zoom-reset" }));
}

blockNativeTouch(stageElement);
for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"] as const) stageElement.addEventListener(type, onPointer);
stageElement.addEventListener("wheel", onWheel, { passive: false });
for (const type of ["contextmenu", "dblclick", "gesturestart"]) document.addEventListener(type, (event) => event.preventDefault());
textInput.addEventListener("input", onTextInput);
textInput.addEventListener("focus", () => keyboardButton.setAttribute("aria-pressed", "true"));
textInput.addEventListener("blur", () => keyboardButton.setAttribute("aria-pressed", "false"));
window.addEventListener("keydown", onKeyDown);
document.addEventListener("visibilitychange", onVisibilityChange);
bindBar();
trackVisualViewport(() => screen.layout());
resetTextInput();
exposeHostApi({
  reconnect: (ticket) => {
    if (source) void connect(ticket, source);
  },
  setInsets: applyInsets,
  setImmersive: applyImmersive,
  desktop: run,
});

if (!firstTicket) fail(MESSAGES.missingTicket);
else if (!source) fail(DESKTOP_LABELS.missingSource);
else void connect(firstTicket, source);
