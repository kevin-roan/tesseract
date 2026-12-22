import type { DesktopInputEvent } from "@tesseract/protocol";
import { DESKTOP_KEYS, DESKTOP_MODIFIERS, type DesktopKey, type DesktopModifier } from "@tesseract/protocol/desktop";

/** The KeyboardEvent fields the mapping reads. */
export type KeyLike = {
  key: string;
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
  isComposing?: boolean;
  altGraph?: boolean;
};

const NAMED_KEYS: Record<string, DesktopKey> = {
  Enter: "enter",
  Escape: "escape",
  Tab: "tab",
  Backspace: "backspace",
  Delete: "delete",
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  Home: "home",
  End: "end",
  PageUp: "pageup",
  PageDown: "pagedown",
  Insert: "insert",
};

const CODE_KEYS: Record<string, DesktopKey> = {
  Space: "space",
  Minus: "minus",
  Equal: "equal",
  BracketLeft: "bracketleft",
  BracketRight: "bracketright",
  Backslash: "backslash",
  Semicolon: "semicolon",
  Quote: "quote",
  Comma: "comma",
  Period: "period",
  Slash: "slash",
  Backquote: "backquote",
};

const MODIFIER_KEYS = new Set(["Control", "Shift", "Alt", "Meta", "AltGraph", "CapsLock", "OS", "Fn"]);

export function isDesktopKey(value: string): value is DesktopKey {
  return (DESKTOP_KEYS as readonly string[]).includes(value);
}

export function isDesktopModifier(value: string): value is DesktopModifier {
  return (DESKTOP_MODIFIERS as readonly string[]).includes(value);
}

function keyFromCode(code: string): DesktopKey | null {
  const letter = /^Key([A-Z])$/.exec(code)?.[1];
  if (letter) return letter.toLowerCase() as DesktopKey;
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1];
  if (digit) return digit as DesktopKey;
  return CODE_KEYS[code] ?? null;
}

function namedKey(key: string): DesktopKey | null {
  const named = NAMED_KEYS[key];
  if (named) return named;
  const fn = /^F(\d{1,2})$/.exec(key)?.[1];
  const lower = `f${fn}`;
  return fn && isDesktopKey(lower) ? lower : null;
}

export function eventModifiers(event: Pick<KeyLike, "ctrlKey" | "altKey" | "shiftKey" | "metaKey">): DesktopModifier[] {
  const modifiers: DesktopModifier[] = [];
  if (event.ctrlKey) modifiers.push("ctrl");
  if (event.altKey) modifiers.push("alt");
  if (event.shiftKey) modifiers.push("shift");
  if (event.metaKey) modifiers.push("meta");
  return modifiers;
}

const isPrintable = (key: string) => [...key].length === 1 && key >= " ";

/**
 * A hardware key press → a desktop input. Named keys (Enter, arrows, F1…) and shortcuts (a key with Ctrl, Alt or
 * Meta: the typed letter or digit, else the physical `code`) are key presses with modifiers; other printable
 * characters are text, or null when `typedByInput` (the focused text field's `input` event sends them instead).
 * Soft keyboards' unidentified keys and IME composition give null.
 */
export function keyEventInput(event: KeyLike, typedByInput: boolean): DesktopInputEvent | null {
  if (event.isComposing || MODIFIER_KEYS.has(event.key) || event.key === "Unidentified" || event.key === "Process" || event.key === "Dead") return null;
  const modifiers = eventModifiers(event);
  const named = namedKey(event.key);
  if (named) return { type: "key", key: named, action: "press", modifiers };
  const shortcut = (event.ctrlKey || event.altKey || event.metaKey) && !event.altGraph;
  if (shortcut) {
    const typed = event.key.toLowerCase();
    const key = isDesktopKey(typed) ? typed : keyFromCode(event.code);
    return key ? { type: "key", key, action: "press", modifiers } : null;
  }
  if (!isPrintable(event.key) || typedByInput) return null;
  return { type: "text", text: event.key };
}

/** Splits text into pieces of at most `max` UTF-16 units without splitting a code point. */
export function chunkText(text: string, max: number): string[] {
  const chunks: string[] = [];
  let chunk = "";
  for (const char of text) {
    if (chunk.length + char.length > max) {
      chunks.push(chunk);
      chunk = "";
    }
    chunk += char;
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

/**
 * What the hidden text field's change means: deleted characters become Backspace presses, inserted text becomes
 * `text` pieces with an Enter press for each line break.
 */
export function textFieldInput(previous: string, current: string, maxText: number): DesktopInputEvent[] {
  let common = 0;
  while (common < previous.length && common < current.length && previous[common] === current[common]) common += 1;
  const events: DesktopInputEvent[] = [];
  for (const _ of previous.slice(common)) events.push({ type: "key", key: "backspace", action: "press", modifiers: [] });
  current
    .slice(common)
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .forEach((line, index) => {
      if (index > 0) events.push({ type: "key", key: "enter", action: "press", modifiers: [] });
      for (const text of chunkText(line, maxText)) events.push({ type: "text", text });
    });
  return events;
}
