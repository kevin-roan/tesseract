import type { AndroidKey, DeviceScreenClientMessage, DeviceScreenServerMessage } from "@tesseract/protocol";
import type { DevicePageCommand, DevicePageState } from "@tesseract/protocol/bridge";
import { KeyBar, Overlay, StatusBadge, type ConnectionState } from "./lib/components";
import {
  ANDROID_HARDWARE_KEYS,
  ANDROID_INPUT,
  ANDROID_QUERY,
  DEFAULT_DEVICE_KIND,
  DEVICE_PROFILES,
  FRAGMENT_KEYS,
  MESSAGES,
  TEXT_INPUT_RESET_LENGTH,
  TEXT_INPUT_SENTINEL,
  type DeviceBarKeyId,
  type DeviceKind,
} from "./lib/config";
import { applyImmersive, applyInsets, blockNativeTouch, requireElement, trackVisualViewport } from "./lib/dom";
import { takeFragment } from "./lib/fragment";
import { FrameCanvas } from "./lib/frame-canvas";
import { canDecodeH264, H264Decoder } from "./lib/h264-decoder";
import { exposeHostApi, hasHost, postToHost } from "./lib/host";
import { PointerSlots } from "./lib/pointer-slots";
import { webSocketUrl } from "./lib/socket";

const kind = (Object.keys(DEVICE_PROFILES) as DeviceKind[]).find((name) => name === document.body.dataset.device) ?? DEFAULT_DEVICE_KIND;
const profile = DEVICE_PROFILES[kind];
const fragment = takeFragment();
const firstTicket = fragment.get(FRAGMENT_KEYS.ticket);
const maxSize = Number(fragment.get(FRAGMENT_KEYS.maxSize) ?? "");
const device = fragment.get(profile.deviceParam);
const embedded = hasHost();
const h264Support = profile.h264 ? canDecodeH264() : Promise.resolve(false);

const stage = requireElement("[data-stage]");
const canvas = requireElement<HTMLCanvasElement>("[data-screen]");
const status = new StatusBadge(requireElement("[data-status]"));
const title = requireElement("[data-title]");
const overlay = new Overlay(requireElement("[data-overlay]"));
const notice = requireElement("[data-notice]");
const keyBar = requireElement("[data-keys]");
const textInput = requireElement<HTMLTextAreaElement>("[data-text-input]");
const screen = new FrameCanvas(stage, canvas);
const pointers = new PointerSlots(ANDROID_INPUT.maxPointers);

let socket: WebSocket | null = null;
let previousText = TEXT_INPUT_SENTINEL;
let decoder: H264Decoder | null = null;
let decoderFailed = false;
let reported: DevicePageState = { state: "connecting", commands: true, reason: null, deviceName: null, width: null, height: null };

function closeDecoder(): void {
  decoder?.close();
  decoder = null;
}

function onDecoderError(): void {
  decoderFailed = true;
  closeDecoder();
  const current = socket;
  socket = null;
  current?.close();
  pointers.releaseAll();
  showServerError(MESSAGES.decoderFailed);
}

function report(patch: Partial<DevicePageState>): void {
  reported = { ...reported, ...patch };
  postToHost({ type: profile.stateMessage, ...reported });
}

function setState(state: ConnectionState, text: string, reason: string | null = null): void {
  status.set(state, text);
  notice.textContent = text;
  notice.hidden = state !== "connecting";
  report({ state, reason });
}

function requestReconnect(): void {
  if (!hasHost()) {
    overlay.show(MESSAGES.reconnectFromApp);
    return;
  }
  overlay.hide();
  setState("connecting", MESSAGES.connecting);
  postToHost({ type: profile.needTicketMessage });
}

function showDisconnected(reason: string | null): void {
  setState("disconnected", MESSAGES.disconnected, reason);
  overlay.show(reason ? `${MESSAGES.disconnected}: ${reason}` : MESSAGES.disconnected, { label: MESSAGES.reconnect, run: requestReconnect });
}

/** The daemon refused or ended the stream on purpose: no automatic retry, only the button. */
function showServerError(message: string): void {
  setState("error", message, message);
  overlay.show(message, { label: MESSAGES.reconnect, run: requestReconnect });
}

function send(message: DeviceScreenClientMessage): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function receive(message: DeviceScreenServerMessage): string | null {
  if (message.type === "error") return message.message;
  if (message.type === "meta") {
    title.textContent = message.deviceName || profile.title;
    reported = { ...reported, deviceName: message.deviceName || null, width: message.width, height: message.height };
    setState("connected", MESSAGES.connected);
    closeDecoder();
    if (message.codec === "h264") decoder = new H264Decoder((frame) => screen.drawFrame(frame), onDecoderError);
  } else if (message.width !== reported.width || message.height !== reported.height) {
    report({ width: message.width, height: message.height });
  }
  screen.setScreenSize({ width: message.width, height: message.height });
  return null;
}

function screenQuery(h264: boolean): string {
  const params = new URLSearchParams();
  if (Number.isInteger(maxSize) && maxSize > 0) params.set(ANDROID_QUERY.maxSize, String(maxSize));
  if (device) params.set(profile.deviceParam, device);
  if (h264 && !decoderFailed) params.set(ANDROID_QUERY.codec, "h264");
  const query = params.toString();
  return query ? `&${query}` : "";
}

async function connect(ticket: string): Promise<void> {
  const previous = socket;
  socket = null;
  previous?.close();
  closeDecoder();
  overlay.hide();
  setState("connecting", MESSAGES.connecting);
  const query = screenQuery(await h264Support);
  const ws = new WebSocket(`${webSocketUrl(profile.screenPath, ticket)}${query}`);
  ws.binaryType = "arraybuffer";
  socket = ws;
  let serverError: string | null = null;
  ws.addEventListener("message", (event: MessageEvent<unknown>) => {
    if (socket !== ws) return;
    if (event.data instanceof ArrayBuffer) {
      if (decoder) decoder.push(event.data);
      else screen.push(event.data);
      return;
    }
    if (typeof event.data !== "string") return;
    try {
      serverError = receive(JSON.parse(event.data) as DeviceScreenServerMessage) ?? serverError;
    } catch {}
  });
  ws.addEventListener("close", (event) => {
    if (socket !== ws) return;
    socket = null;
    pointers.releaseAll();
    closeDecoder();
    if (serverError) showServerError(serverError);
    else showDisconnected(event.wasClean ? null : "connection lost");
  });
}

function point(event: { clientX: number; clientY: number }) {
  const size = screen.screenSize;
  const position = screen.toScreen(event.clientX, event.clientY);
  return size && position ? { ...position, width: size.width, height: size.height } : null;
}

function touch(action: "down" | "move" | "up" | "cancel", pointerId: number, event: PointerEvent): void {
  const position = point(event);
  if (position) send({ type: "touch", action, pointerId, ...position, pressure: action === "up" ? 0 : 1 });
}

blockNativeTouch(canvas);
canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  if (event.pointerType === "mouse" && event.button !== 0) return;
  const slot = pointers.acquire(event.pointerId);
  if (slot === null) return;
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {}
  touch("down", slot, event);
});

canvas.addEventListener("pointermove", (event) => {
  const slot = pointers.get(event.pointerId);
  if (slot === null) return;
  event.preventDefault();
  touch("move", slot, event);
});

const endPointer = (action: "up" | "cancel") => (event: PointerEvent) => {
  const slot = pointers.release(event.pointerId);
  if (slot === null) return;
  event.preventDefault();
  touch(action, slot, event);
};
canvas.addEventListener("pointerup", endPointer("up"));
canvas.addEventListener("pointercancel", endPointer("cancel"));
canvas.addEventListener("contextmenu", (event) => event.preventDefault());

const clampScroll = (value: number) => Math.max(-ANDROID_INPUT.maxScroll, Math.min(ANDROID_INPUT.maxScroll, value));

canvas.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    const position = point(event);
    if (!position) return;
    const step = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? ANDROID_INPUT.wheelPixelsPerStep : ANDROID_INPUT.wheelLinesPerStep;
    const hscroll = clampScroll(event.deltaX / step);
    const vscroll = clampScroll(-event.deltaY / step);
    if (hscroll || vscroll) send({ type: "scroll", ...position, hscroll, vscroll });
  },
  { passive: false },
);

function sendKey(key: AndroidKey): void {
  send({ type: "key", key });
}

const utf8Length = (codePoint: number) => (codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4);

/** Chunks of at most `maxTextBytes` UTF-8 bytes, never splitting a code point (or a surrogate pair). */
function sendText(text: string): void {
  let chunk = "";
  let bytes = 0;
  for (const char of text) {
    const size = utf8Length(char.codePointAt(0) ?? 0);
    if (bytes + size > ANDROID_INPUT.maxTextBytes) {
      send({ type: "text", text: chunk });
      chunk = "";
      bytes = 0;
    }
    chunk += char;
    bytes += size;
  }
  if (chunk) send({ type: "text", text: chunk });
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
  resetTextInput();
  textInput.focus();
}

function run(command: DevicePageCommand): void {
  if (command.kind === "key-bar") keyBar.hidden = !command.visible;
  else if (command.kind === "keyboard") setKeyboard(command.open);
  else if (command.kind === "rotate") send({ type: "rotate" });
  else sendKey(command.key);
}

function pressBarKey(key: DeviceBarKeyId): void {
  if (key === "keyboard") setKeyboard(document.activeElement !== textInput);
  else if (key === "rotate") run({ kind: "rotate" });
  else run({ kind: "key", key });
}

const bar = new KeyBar<DeviceBarKeyId>(keyBar, profile.bar, pressBarKey);

textInput.addEventListener("input", () => {
  const current = textInput.value;
  let common = 0;
  while (common < previousText.length && common < current.length && previousText[common] === current[common]) common += 1;
  for (let i = common; i < previousText.length; i += 1) sendKey("del");
  const inserted = current.slice(common);
  const lines = inserted.split("\n");
  lines.forEach((line, index) => {
    if (index > 0) sendKey("enter");
    if (line) sendText(line);
  });
  if (current.length === 0 || current.length > TEXT_INPUT_RESET_LENGTH) resetTextInput();
  else previousText = current;
});

textInput.addEventListener("keydown", (event) => {
  const key = ANDROID_HARDWARE_KEYS[event.key];
  if (!key) return;
  event.preventDefault();
  sendKey(key);
});

textInput.addEventListener("focus", () => bar.setActive("keyboard", true));
textInput.addEventListener("blur", () => bar.setActive("keyboard", false));

title.textContent = profile.title;
requireElement("[data-bar]").hidden = embedded;
trackVisualViewport(() => screen.layout());
exposeHostApi({ reconnect: (ticket: string) => void connect(ticket), setInsets: applyInsets, setImmersive: applyImmersive, device: run });
resetTextInput();

if (!firstTicket) {
  setState("error", MESSAGES.missingTicket);
  overlay.show(MESSAGES.missingTicket);
} else {
  void connect(firstTicket);
}
