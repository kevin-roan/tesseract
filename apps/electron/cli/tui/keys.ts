import { StringDecoder } from "node:string_decoder";
import type { KeyEvent, MouseEvent } from "./types";

const PASTE_START = "\x1b[200~";
const PASTE_END = "\x1b[201~";
const OSC_REPLY_RE = /^\x1b\]\d+;[^\x07\x1b]*(?:\x07|\x1b\\)/;
const OSC_PARTIAL_RE = /^\x1b\](?:\d+(?:;[^\x07\x1b]*\x1b?)?)?$/;

const CSI_FINAL_KEYS: Record<string, string> = {
  A: "up",
  B: "down",
  C: "right",
  D: "left",
  H: "home",
  F: "end",
  E: "clear",
  P: "f1",
  Q: "f2",
  R: "f3",
  S: "f4",
};

const CSI_TILDE_KEYS: Record<number, string> = {
  1: "home",
  2: "insert",
  3: "delete",
  4: "end",
  5: "pageup",
  6: "pagedown",
  7: "home",
  8: "end",
  11: "f1",
  12: "f2",
  13: "f3",
  14: "f4",
  15: "f5",
  17: "f6",
  18: "f7",
  19: "f8",
  20: "f9",
  21: "f10",
  23: "f11",
  24: "f12",
};

const SS3_KEYS: Record<string, string> = {
  A: "up",
  B: "down",
  C: "right",
  D: "left",
  H: "home",
  F: "end",
  M: "return",
  P: "f1",
  Q: "f2",
  R: "f3",
  S: "f4",
};

const SPECIAL_CODEPOINTS: Record<number, string> = {
  8: "backspace",
  9: "tab",
  13: "return",
  27: "escape",
  32: "space",
  127: "backspace",
};

const NAME_ALIASES: Record<string, string> = {
  enter: "return",
  esc: "escape",
  del: "delete",
  bs: "backspace",
  pgup: "pageup",
  pgdn: "pagedown",
};

function makeKey(
  raw: string,
  name: string,
  mods: { ctrl?: boolean; alt?: boolean; shift?: boolean; meta?: boolean } = {},
  extra: { paste?: string; mouse?: MouseEvent } = {},
): KeyEvent {
  const ev: KeyEvent = {
    raw,
    name,
    ctrl: Boolean(mods.ctrl),
    alt: Boolean(mods.alt),
    shift: Boolean(mods.shift),
    meta: Boolean(mods.meta),
  };
  if (extra.paste !== undefined) ev.paste = extra.paste;
  if (extra.mouse !== undefined) ev.mouse = extra.mouse;
  return ev;
}

function decodeModifierParam(param: number): { shift: boolean; alt: boolean; ctrl: boolean; meta: boolean } {
  const bits = Math.max(0, param - 1);
  return {
    shift: (bits & 1) !== 0,
    alt: (bits & 2) !== 0,
    ctrl: (bits & 4) !== 0,
    meta: (bits & 8) !== 0,
  };
}

function safeCodePoint(code: number): string | null {
  if (!Number.isInteger(code) || code < 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return null;
  return String.fromCodePoint(code);
}

function decodeKeyCode(code: number): { name: string; shifted: boolean } {
  const special = SPECIAL_CODEPOINTS[code];
  if (special) return { name: special, shifted: false };
  if (code >= 65 && code <= 90) return { name: String.fromCharCode(code + 32), shifted: true };
  if (code >= 1 && code <= 26) return { name: String.fromCharCode(code + 96), shifted: false };
  const ch = safeCodePoint(code);
  return { name: ch ?? "", shifted: false };
}

function parseSgrMouse(raw: string, body: string, finalChar: string): KeyEvent | null {
  const parts = body.slice(1).split(";");
  if (parts.length !== 3) return null;
  const b = Number.parseInt(parts[0]!, 10);
  const x = Number.parseInt(parts[1]!, 10);
  const y = Number.parseInt(parts[2]!, 10);
  if (Number.isNaN(b) || Number.isNaN(x) || Number.isNaN(y)) return null;

  const shift = (b & 4) !== 0;
  const alt = (b & 8) !== 0;
  const ctrl = (b & 16) !== 0;
  const isWheel = (b & 64) !== 0;
  const kind: MouseEvent["kind"] = isWheel
    ? (b & 1) === 0
      ? "wheel_up"
      : "wheel_down"
    : finalChar === "m"
      ? "release"
      : "press";
  const button = isWheel ? (b & 1) === 0 ? 64 : 65 : b & 3;
  return makeKey(raw, "mouse", { ctrl, alt, shift }, { mouse: { kind, button, x, y } });
}

function parseCsi(raw: string, params: string, finalChar: string, forceAlt: boolean): KeyEvent {
  if (finalChar === "Z") {
    return makeKey(raw, "tab", { shift: true, alt: forceAlt });
  }

  if ((finalChar === "M" || finalChar === "m") && params.startsWith("<")) {
    const mouse = parseSgrMouse(raw, params, finalChar);
    if (mouse) return mouse;
  }

  const segments = params ? params.split(";") : [];
  const firstRaw = segments[0] ?? "";
  const firstNum = Number.parseInt(firstRaw.split(":")[0] || "0", 10);

  if (finalChar === "u") {
    const modPart = segments[1] ? Number.parseInt(segments[1].split(":")[0] || "1", 10) : 1;
    const mods = decodeModifierParam(modPart);
    const decoded = decodeKeyCode(firstNum);
    return makeKey(raw, decoded.name, {
      ctrl: mods.ctrl,
      alt: mods.alt || forceAlt,
      shift: mods.shift || decoded.shifted,
      meta: mods.meta,
    });
  }

  if (finalChar === "~") {
    if (firstNum === 27 && segments.length >= 3) {
      const modNum = Number.parseInt(segments[1] || "1", 10);
      const codeNum = Number.parseInt(segments[2] || "0", 10);
      const mods = decodeModifierParam(modNum);
      const decoded = decodeKeyCode(codeNum);
      return makeKey(raw, decoded.name, {
        ctrl: mods.ctrl,
        alt: mods.alt || forceAlt,
        shift: mods.shift || decoded.shifted,
        meta: mods.meta,
      });
    }
    const modNum = segments[1] ? Number.parseInt(segments[1].split(":")[0] || "1", 10) : 1;
    const mods = decodeModifierParam(modNum);
    const name = CSI_TILDE_KEYS[firstNum] ?? raw;
    return makeKey(raw, name, {
      ctrl: mods.ctrl,
      alt: mods.alt || forceAlt,
      shift: mods.shift,
      meta: mods.meta,
    });
  }

  const finalName = CSI_FINAL_KEYS[finalChar];
  if (finalName) {
    const modNum = segments[1] ? Number.parseInt(segments[1].split(":")[0] || "1", 10) : 1;
    const mods = decodeModifierParam(modNum);
    return makeKey(raw, finalName, {
      ctrl: mods.ctrl,
      alt: mods.alt || forceAlt,
      shift: mods.shift,
      meta: mods.meta,
    });
  }

  return makeKey(raw, raw, { alt: forceAlt });
}

function findCsiEnd(chunk: string, start: number): number {
  for (let i = start; i < chunk.length; i++) {
    const code = chunk.charCodeAt(i);
    if (code >= 0x40 && code <= 0x7e) return i;
    if (code < 0x20 || code > 0x3f) return -2;
  }
  return -1;
}

function parseSingleChar(ch: string, forceAlt: boolean): KeyEvent {
  const code = ch.codePointAt(0)!;
  if (code === 0) return makeKey(ch, "space", { ctrl: true, alt: forceAlt });
  if (code === 8 || code === 127) return makeKey(ch, "backspace", { alt: forceAlt });
  if (code === 9) return makeKey(ch, "tab", { alt: forceAlt });
  if (code === 10 || code === 13) return makeKey(ch, "return", { alt: forceAlt });
  if (code >= 1 && code <= 26) {
    return makeKey(ch, String.fromCharCode(code + 96), { ctrl: true, alt: forceAlt });
  }
  if (code === 32) return makeKey(ch, "space", { alt: forceAlt });
  if (code >= 65 && code <= 90) {
    return makeKey(ch, ch.toLowerCase(), { shift: true, alt: forceAlt });
  }
  return makeKey(ch, ch, { alt: forceAlt });
}

function parseChunkInternal(chunk: string, allowIncomplete: boolean): { events: KeyEvent[]; rest: string } {
  const events: KeyEvent[] = [];
  let i = 0;

  while (i < chunk.length) {
    const ch = chunk[i]!;

    if (ch === "\x1b") {
      if (i + 1 >= chunk.length) {
        if (allowIncomplete) return { events, rest: chunk.slice(i) };
        events.push(makeKey("\x1b", "escape"));
        i += 1;
        continue;
      }

      if (chunk.startsWith(PASTE_START, i)) {
        const endIdx = chunk.indexOf(PASTE_END, i + PASTE_START.length);
        if (endIdx === -1) {
          if (allowIncomplete) return { events, rest: chunk.slice(i) };
          const content = chunk.slice(i + PASTE_START.length);
          events.push(makeKey(chunk.slice(i), "paste", {}, { paste: content }));
          return { events, rest: "" };
        }
        const content = chunk.slice(i + PASTE_START.length, endIdx);
        const raw = chunk.slice(i, endIdx + PASTE_END.length);
        events.push(makeKey(raw, "paste", {}, { paste: content }));
        i = endIdx + PASTE_END.length;
        continue;
      }

      if (allowIncomplete && PASTE_START.startsWith(chunk.slice(i))) {
        return { events, rest: chunk.slice(i) };
      }

      const next = chunk[i + 1]!;
      if (next === "[") {
        const end = findCsiEnd(chunk, i + 2);
        if (end === -1) {
          if (allowIncomplete) return { events, rest: chunk.slice(i) };
          events.push(makeKey(chunk.slice(i), "escape"));
          return { events, rest: "" };
        }
        if (end >= 0) {
          const raw = chunk.slice(i, end + 1);
          const params = chunk.slice(i + 2, end);
          const finalChar = chunk[end]!;
          events.push(parseCsi(raw, params, finalChar, false));
          i = end + 1;
          continue;
        }
      }

      if (next === "]") {
        const reply = OSC_REPLY_RE.exec(chunk.slice(i));
        if (reply) {
          i += reply[0].length;
          continue;
        }
        if (allowIncomplete && OSC_PARTIAL_RE.test(chunk.slice(i))) return { events, rest: chunk.slice(i) };
      }

      if (next === "O") {
        if (i + 2 >= chunk.length) {
          if (allowIncomplete) return { events, rest: chunk.slice(i) };
          events.push(makeKey("\x1b", "escape"));
          events.push(makeKey("O", "o", { shift: true }));
          i += 2;
          continue;
        }
        const codeChar = chunk[i + 2]!;
        const name = SS3_KEYS[codeChar];
        if (name) {
          events.push(makeKey(chunk.slice(i, i + 3), name));
          i += 3;
          continue;
        }
        i += 3;
        continue;
      }

      if (next === "\x1b") {
        if (i + 2 < chunk.length && chunk[i + 2] === "[") {
          const end = findCsiEnd(chunk, i + 3);
          if (end === -1) {
            if (allowIncomplete) return { events, rest: chunk.slice(i) };
          } else if (end >= 0) {
            const raw = chunk.slice(i, end + 1);
            const params = chunk.slice(i + 3, end);
            const finalChar = chunk[end]!;
            events.push(parseCsi(raw, params, finalChar, true));
            i = end + 1;
            continue;
          }
        }
        if (allowIncomplete && i + 2 >= chunk.length) {
          return { events, rest: chunk.slice(i) };
        }
        events.push(makeKey("\x1b", "escape"));
        i += 1;
        continue;
      }

      const cp = chunk.codePointAt(i + 1)!;
      const len = cp > 0xffff ? 2 : 1;
      const altChar = chunk.slice(i + 1, i + 1 + len);
      const ev = parseSingleChar(altChar, true);
      ev.raw = `\x1b${altChar}`;
      events.push(ev);
      i += 1 + len;
      continue;
    }

    if (ch === "\r" && chunk[i + 1] === "\n") {
      events.push(makeKey("\r\n", "return"));
      i += 2;
      continue;
    }

    const cp = chunk.codePointAt(i)!;
    const len = cp > 0xffff ? 2 : 1;
    const charStr = chunk.slice(i, i + len);
    events.push(parseSingleChar(charStr, false));
    i += len;
  }

  return { events, rest: "" };
}

export function parseKeys(chunk: string): KeyEvent[] {
  return parseChunkInternal(chunk, false).events;
}

export function createKeyDecoder(options?: { escapeTimeoutMs?: number }): {
  push(chunk: Buffer | string): KeyEvent[];
  flush(): KeyEvent[];
  isPasting(): boolean;
} {
  void options?.escapeTimeoutMs;
  const utf8 = new StringDecoder("utf8");
  let buffer = "";
  const isPasting = () => {
    const start = buffer.indexOf(PASTE_START);
    return start !== -1 && buffer.indexOf(PASTE_END, start + PASTE_START.length) === -1;
  };

  return {
    push(chunk: Buffer | string): KeyEvent[] {
      const text = typeof chunk === "string" ? chunk : utf8.write(chunk);
      if (!text && !buffer) return [];
      buffer += text;
      const result = parseChunkInternal(buffer, true);
      buffer = result.rest;
      return result.events;
    },
    flush(): KeyEvent[] {
      if (isPasting()) return [];
      const tail = utf8.end();
      const pending = buffer + tail;
      buffer = "";
      if (!pending) return [];
      return parseChunkInternal(pending, false).events;
    },
    isPasting,
  };
}

function normalizeKeyName(name: string): string {
  const lower = name.toLowerCase();
  return NAME_ALIASES[lower] ?? lower;
}

export function isKey(
  ev: KeyEvent,
  spec: { name: string; ctrl?: boolean; alt?: boolean; shift?: boolean },
): boolean {
  return (
    normalizeKeyName(ev.name) === normalizeKeyName(spec.name) &&
    ev.ctrl === Boolean(spec.ctrl) &&
    ev.alt === Boolean(spec.alt) &&
    ev.shift === Boolean(spec.shift)
  );
}

export function isPrintable(ev: KeyEvent): boolean {
  if (ev.ctrl || ev.alt || ev.meta || ev.paste !== undefined || ev.mouse !== undefined) {
    return false;
  }
  if (ev.name === "space") return true;
  if (!ev.raw) return false;
  const cp = ev.raw.codePointAt(0)!;
  const expectedLen = cp > 0xffff ? 2 : 1;
  return ev.raw.length === expectedLen && cp >= 0x20 && cp !== 0x7f;
}
