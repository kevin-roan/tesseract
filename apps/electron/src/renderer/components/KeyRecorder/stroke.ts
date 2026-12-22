import type { Platform } from "../../../shared/runtime";
import type { KeyInput } from "../../app/shortcuts/match";
import { CODE_NAMES, IGNORED_KEYS, KEY_NAMES } from "./constants";

const isLetter = (key: string) => key.toLowerCase() !== key.toUpperCase();

function keyName(input: KeyInput): { name: string; shifted: boolean } | null {
  const { key, code } = input;
  const byCode = CODE_NAMES[code];
  if (byCode) return { name: byCode, shifted: true };
  const named = KEY_NAMES[key];
  if (named) return { name: named, shifted: key !== "+" };
  if (key.length > 1) return { name: key, shifted: true };
  if (code.startsWith("Numpad")) return null;
  const typed = /^[\x21-\x7e]$/.test(key) ? key : (/^(?:Key|Digit)(.)$/.exec(code)?.[1] ?? key);
  if (isLetter(typed)) return { name: typed.toUpperCase().length === 1 ? typed.toUpperCase() : typed, shifted: true };
  return { name: typed, shifted: /\d/.test(typed) };
}

/** The accelerator a key press is written as; null for modifiers and keys that cannot be bound. */
export function strokeFromInput(input: KeyInput, platform: Platform): string | null {
  if (IGNORED_KEYS.has(input.key)) return null;
  const pressed = keyName(input);
  if (!pressed) return null;
  const mac = platform === "darwin";
  return [
    input.metaKey && mac ? "CmdOrCtrl" : null,
    input.ctrlKey ? "Ctrl" : null,
    input.altKey ? "Alt" : null,
    input.shiftKey && pressed.shifted ? "Shift" : null,
    input.metaKey && !mac ? "Super" : null,
    pressed.name,
  ]
    .filter(Boolean)
    .join("+");
}
