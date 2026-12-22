import { useState } from "react";
import { parseVimEscape } from "../../../../../shared/keybindings";

export const isVimEscape = (value: string) => parseVimEscape(value) === value;

/** Keeps what is typed until it is valid and Enter or leaving the field saves it. */
export function useEscapeEntry(saved: string, onSave: (value: string) => void) {
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? saved;
  const valid = isVimEscape(value);
  const commit = () => {
    if (valid && value !== saved) onSave(value);
    if (valid) setTyped(null);
  };
  const leave = () => {
    commit();
    setTyped(null);
  };
  return { value, valid, change: setTyped, commit, leave };
}
