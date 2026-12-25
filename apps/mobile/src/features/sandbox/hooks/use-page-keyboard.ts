import { useCallback, useEffect, useState } from "react";
import { Keyboard } from "react-native";

/** The phone keyboard typing into a page; `show` must be stable. Closes when the user hides the keyboard or `enabled` ends. */
export function usePageKeyboard(show: (open: boolean) => void, enabled: boolean) {
  const [wanted, setWanted] = useState(false);
  const open = wanted && enabled;

  if (wanted && !enabled) setWanted(false);

  const close = useCallback(() => setWanted(false), []);

  useEffect(() => {
    if (!open) return;
    show(true);
    const hidden = Keyboard.addListener("keyboardDidHide", close);
    return () => {
      hidden.remove();
      show(false);
    };
  }, [open, show, close]);

  return { open, close, toggle: () => setWanted(!open) };
}
