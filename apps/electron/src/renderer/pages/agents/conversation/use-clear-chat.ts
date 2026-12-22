import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MODAL_SELECTOR } from "../../../app/shortcuts/constants";
import { useAccelerator, useKeyCommands, useShortcutKeys } from "../../../app/shortcuts";
import type { ComposerClear } from "../../../components/Composer";
import { CLEAR_LABELS } from "../../../features/agents/labels";

export function useClearChat(onClear: () => void, enabled: boolean) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const shortcut = useShortcutKeys()("chatClear");
  const run = useCallback(() => {
    onClear();
    rootRef.current?.querySelector("textarea")?.focus();
  }, [onClear]);
  useKeyCommands({ chatClear: run }, enabled);

  /** The global shortcuts stop at a dialog, also for the chat shown inside it. */
  const [inDialog, setInDialog] = useState(false);
  useEffect(() => setInDialog(Boolean(rootRef.current?.closest(MODAL_SELECTOR))), []);
  useAccelerator(shortcut.includes(" ") ? "" : shortcut, rootRef, enabled && inDialog, run);

  const clear = useMemo<ComposerClear>(
    () => ({ label: CLEAR_LABELS.button, shortcut, disabled: !enabled, onClear: run }),
    [enabled, run, shortcut],
  );
  return { rootRef, clear };
}
