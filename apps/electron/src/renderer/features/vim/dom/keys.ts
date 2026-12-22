import { VIM_CONTROL_KEYS, VIM_EDITING_KEYS } from "../constants";

/** The engine's name for a key press, or null when the browser and the app keep it. */
export function vimKey(event: KeyboardEvent): string | null {
  const { key } = event;
  const typesWithAltGraph = event.getModifierState("AltGraph");
  if (!typesWithAltGraph && (event.altKey || event.metaKey)) return null;
  if (!typesWithAltGraph && event.ctrlKey) {
    if (event.shiftKey) return null;
    if (key === "[") return "Escape";
    return VIM_CONTROL_KEYS.includes(key.toLowerCase()) ? `Ctrl+${key.toLowerCase()}` : null;
  }
  if (Array.from(key).length === 1) return key;
  return VIM_EDITING_KEYS.includes(key) && !event.shiftKey ? key : null;
}

export const isTyped = (key: string): boolean => Array.from(key).length === 1;
