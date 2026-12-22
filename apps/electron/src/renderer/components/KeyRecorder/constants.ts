import { MODIFIER_KEYS } from "../../app/shortcuts/constants";

export const MAX_STROKES = 4;

export const IGNORED_KEYS: ReadonlySet<string> = new Set([...MODIFIER_KEYS, "Dead", "Process", "Unidentified", "Compose", "NumLock", "ScrollLock", "FnLock", "Hyper", "Super"]);

export const CODE_NAMES: Record<string, string | undefined> = {
  NumpadAdd: "NumpadAdd",
  NumpadSubtract: "NumpadSubtract",
  Numpad0: "Numpad0",
};

export const KEY_NAMES: Record<string, string | undefined> = {
  " ": "Space",
  "\u00a0": "Space",
  "+": "Plus",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
};
