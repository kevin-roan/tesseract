import { useEffect } from "react";

import { useSettingsStore } from "@/features/settings/store/settings-store";
import { createLogger } from "@/lib/logger";
import { addOverlayListener, canDrawOverlays, isOverlaySupported, startOverlay, stopOverlay } from "@/modules/tesseract-island";

const log = createLogger("overlay");

/** Android: keeps the chat bubble over other apps running as the settings ask, from each launch on. */
export function useOverlayService(): void {
  const floatOverApps = useSettingsStore((state) => state.floatOverApps);
  const shake = useSettingsStore((state) => state.shakeToChat);
  const setFloatOverApps = useSettingsStore((state) => state.setFloatOverApps);
  const wanted = floatOverApps && isOverlaySupported() && canDrawOverlays();

  useEffect(() => {
    if (!isOverlaySupported()) return;
    const change = wanted ? startOverlay({ shake }) : stopOverlay();
    change.catch((error: unknown) => log.warn("could not change the overlay", error));
  }, [wanted, shake]);

  /** The bubble's notification can turn it off too. */
  useEffect(() => {
    const subscription = addOverlayListener(({ running }) => {
      if (!running) setFloatOverApps(false);
    });
    return () => subscription.remove();
  }, [setFloatOverApps]);
}
