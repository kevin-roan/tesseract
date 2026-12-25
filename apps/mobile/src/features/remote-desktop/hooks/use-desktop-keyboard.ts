import { useCallback, useMemo, useState } from "react";
import type { DesktopModifier, DesktopPageCommand, DesktopPublisherInfo } from "@tesseract/protocol";

import { usePageKeyboard } from "@/features/sandbox/hooks/use-page-keyboard";

import type { DesktopShortcut } from "../types";
import { CHARACTER_KEYS, NAMED_KEYS, comboKeys, keyCommand, modifierKeys, toggleModifier } from "../utils/keys";

/** The page's soft keyboard plus the shortcut bar's sticky modifiers, which hold for one key. */
export function useDesktopKeyboard(
  send: (command: DesktopPageCommand) => void,
  enabled: boolean,
  platform: DesktopPublisherInfo["platform"] | null,
) {
  const show = useCallback((open: boolean) => send({ kind: "keyboard", open }), [send]);
  const { open, toggle, close } = usePageKeyboard(show, enabled);
  const [held, setHeld] = useState<readonly DesktopModifier[]>([]);

  if (!open && held.length > 0) setHeld([]);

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

  return { open, toggle, close, modifiers, keys, press, hold };
}

export type DesktopKeyboardState = ReturnType<typeof useDesktopKeyboard>;
