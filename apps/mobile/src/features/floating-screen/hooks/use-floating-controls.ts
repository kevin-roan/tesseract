import { useCallback, useEffect } from "react";

import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { useFloatingScreenStore } from "../store/floating-screen-store";

/** The window's own buttons; it closes by itself once its computer is unpaired. */
export function useFloatingControls(sandboxId: string, unpaired: boolean, openFull: () => void) {
  const open = useFloatingScreenStore((state) => state.open);
  const minimize = useFloatingScreenStore((state) => state.minimize);
  const restore = useFloatingScreenStore((state) => state.restore);
  const close = useFloatingScreenStore((state) => state.close);

  useEffect(() => {
    if (unpaired) close();
  }, [unpaired, close]);

  const expand = useCallback(() => {
    const { activeId, setActive } = useSandboxStore.getState();
    close();
    if (activeId !== sandboxId) setActive(sandboxId);
    openFull();
  }, [close, sandboxId, openFull]);

  return { open, minimize, restore, close, expand };
}
