import { useCallback, useEffect, useMemo, useState } from "react";
import { Keyboard } from "react-native";
import type { DesktopModifier, DesktopPageCommand, DesktopPublisherInfo } from "@tesseract/protocol";

import type { DesktopShortcut } from "../types";
import { CHARACTER_KEYS, NAMED_KEYS, comboKeys, keyCommand, modifierKeys, toggleModifier } from "../utils/keys";

/** The page's soft keyboard plus the shortcut bar's sticky modifiers, which hold for one key. */
export function useDesktopKeyboard(
  send: (command: DesktopPageCommand) => void,
  enabled: boolean,
  platform: DesktopPublisherInfo["platform"] | null,
) {
  const [wanted, setWanted] = useState(false);
  const [held, setHeld] = useState<readonly DesktopModifier[]>([]);
  const open = wanted && enabled;

  if (wanted && !enabled) setWanted(false);

  const close = useCallback(() => {
    setWanted(false);
    setHeld([]);
  }, []);

  useEffect(() => {
    if (!open) return;
    send({ kind: "keyboard", open: true });
    const hidden = Keyboard.addListener("keyboardDidHide", close);
    return () => {
      hidden.remove();
      send({ kind: "keyboard", open: false });
    };
  }, [open, send, close]);

  const press = useCallback(
    (shortcut: DesktopShortcut) => {
      send(keyCommand(shortcut, held));
      setHeld([]);
    },
    [send, held],
  );
  const hold = useCallback((modifier: DesktopModifier) => setHeld((current) => toggleModifier(current, modifier)), []);

  const modifiers = useMemo(() => modifierKeys(platform).map((key) => ({ ...key, active: held.includes(key.modifier) })), [platform, held]);
  const keys = useMemo(() => [...NAMED_KEYS, ...(held.length > 0 ? CHARACTER_KEYS : comboKeys(platform))], [held.length, platform]);

  return { open, toggle: () => (open ? close() : setWanted(true)), close, modifiers, keys, press, hold };
}

export type DesktopKeyboardState = ReturnType<typeof useDesktopKeyboard>;
