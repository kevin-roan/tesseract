import { DESKTOP_KEYS, type DesktopKey } from "@tesseract/protocol";

const LETTERS = "abcdefghijklmnopqrstuvwxyz".split("");
const DIGITS = "0123456789".split("");

function table<T>(entries: Record<string, T>): ReadonlyMap<DesktopKey, T> {
  const missing = DESKTOP_KEYS.filter((key) => !(key in entries));
  if (missing.length > 0) throw new Error(`Unmapped desktop keys: ${missing.join(", ")}`);
  return new Map(Object.entries(entries) as [DesktopKey, T][]);
}

function functionKeys<T>(code: (index: number) => T): Record<string, T> {
  return Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`f${index + 1}`, code(index + 1)]));
}

function zip<T>(names: readonly string[], codes: readonly T[]): Record<string, T> {
  return Object.fromEntries(names.map((name, index) => [name, codes[index] as T]));
}

/** X11 keysym names (keysymdef.h) as xdotool reads them. */
export const X_KEYSYMS = table<string>({
  ...zip(LETTERS, LETTERS),
  ...zip(DIGITS, DIGITS),
  ...functionKeys((index) => `F${index}`),
  enter: "Return",
  escape: "Escape",
  tab: "Tab",
  backspace: "BackSpace",
  delete: "Delete",
  space: "space",
  up: "Up",
  down: "Down",
  left: "Left",
  right: "Right",
  home: "Home",
  end: "End",
  pageup: "Prior",
  pagedown: "Next",
  insert: "Insert",
  minus: "minus",
  equal: "equal",
  bracketleft: "bracketleft",
  bracketright: "bracketright",
  backslash: "backslash",
  semicolon: "semicolon",
  quote: "apostrophe",
  comma: "comma",
  period: "period",
  slash: "slash",
  backquote: "grave",
  ctrl: "Control_L",
  alt: "Alt_L",
  shift: "Shift_L",
  meta: "Super_L",
});

/** Linux input event codes (input-event-codes.h) for ydotool. */
export const EVDEV_CODES = table<number>({
  ...zip("qwertyuiop".split(""), [16, 17, 18, 19, 20, 21, 22, 23, 24, 25]),
  ...zip("asdfghjkl".split(""), [30, 31, 32, 33, 34, 35, 36, 37, 38]),
  ...zip("zxcvbnm".split(""), [44, 45, 46, 47, 48, 49, 50]),
  ...zip("1234567890".split(""), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
  ...functionKeys((index) => (index <= 10 ? 58 + index : 76 + index)),
  enter: 28,
  escape: 1,
  tab: 15,
  backspace: 14,
  delete: 111,
  space: 57,
  up: 103,
  down: 108,
  left: 105,
  right: 106,
  home: 102,
  end: 107,
  pageup: 104,
  pagedown: 109,
  insert: 110,
  minus: 12,
  equal: 13,
  bracketleft: 26,
  bracketright: 27,
  backslash: 43,
  semicolon: 39,
  quote: 40,
  comma: 51,
  period: 52,
  slash: 53,
  backquote: 41,
  ctrl: 29,
  alt: 56,
  shift: 42,
  meta: 125,
});

/** macOS virtual key codes (Carbon HIToolbox/Events.h, ANSI layout positions). */
export const MAC_KEYCODES = table<number>({
  ...zip("asdfhgzxcv".split(""), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]),
  ...zip("bqweryt".split(""), [11, 12, 13, 14, 15, 16, 17]),
  ...zip("ouipljknm".split(""), [31, 32, 34, 35, 37, 38, 40, 45, 46]),
  ...zip("1234567890".split(""), [18, 19, 20, 21, 23, 22, 26, 28, 25, 29]),
  ...zip(
    Array.from({ length: 12 }, (_, index) => `f${index + 1}`),
    [122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111],
  ),
  enter: 36,
  escape: 53,
  tab: 48,
  backspace: 51,
  delete: 117,
  space: 49,
  up: 126,
  down: 125,
  left: 123,
  right: 124,
  home: 115,
  end: 119,
  pageup: 116,
  pagedown: 121,
  insert: 114,
  minus: 27,
  equal: 24,
  bracketleft: 33,
  bracketright: 30,
  backslash: 42,
  semicolon: 41,
  quote: 39,
  comma: 43,
  period: 47,
  slash: 44,
  backquote: 50,
  ctrl: 59,
  alt: 58,
  shift: 56,
  meta: 55,
});

/** Windows virtual key codes (WinUser.h, US layout for the OEM keys). */
export const WINDOWS_VK = table<number>({
  ...zip(LETTERS, LETTERS.map((letter) => letter.toUpperCase().charCodeAt(0))),
  ...zip(DIGITS, DIGITS.map((digit) => digit.charCodeAt(0))),
  ...functionKeys((index) => 0x6f + index),
  enter: 0x0d,
  escape: 0x1b,
  tab: 0x09,
  backspace: 0x08,
  delete: 0x2e,
  space: 0x20,
  up: 0x26,
  down: 0x28,
  left: 0x25,
  right: 0x27,
  home: 0x24,
  end: 0x23,
  pageup: 0x21,
  pagedown: 0x22,
  insert: 0x2d,
  minus: 0xbd,
  equal: 0xbb,
  bracketleft: 0xdb,
  bracketright: 0xdd,
  backslash: 0xdc,
  semicolon: 0xba,
  quote: 0xde,
  comma: 0xbc,
  period: 0xbe,
  slash: 0xbf,
  backquote: 0xc0,
  ctrl: 0xa2,
  alt: 0xa4,
  shift: 0xa0,
  meta: 0x5b,
});

/** Keys Windows only recognises with KEYEVENTF_EXTENDEDKEY (without it they are the numpad's). */
export const WINDOWS_EXTENDED: ReadonlySet<DesktopKey> = new Set<DesktopKey>([
  "delete",
  "up",
  "down",
  "left",
  "right",
  "home",
  "end",
  "pageup",
  "pagedown",
  "insert",
  "meta",
]);

export function keyCode<T>(codes: ReadonlyMap<DesktopKey, T>, key: DesktopKey): T {
  const code = codes.get(key);
  if (code === undefined) throw new Error(`Unmapped desktop key: ${key}`);
  return code;
}
