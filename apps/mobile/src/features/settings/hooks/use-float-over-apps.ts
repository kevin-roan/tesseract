import { useCallback, useState } from "react";

import { showToast } from "@/components/ui/toast";
import { canDrawOverlays, isOverlaySupported, requestOverlayPermission } from "@/modules/tesseract-island";

import { useSettingsStore } from "../store/settings-store";
import { SETTINGS_COPY } from "../utils/constants";

/** Android's switch for the chat bubble over other apps; `null` where the system has no overlays. */
export function useFloatOverApps() {
  const value = useSettingsStore((state) => state.floatOverApps);
  const save = useSettingsStore((state) => state.setFloatOverApps);
  const [asking, setAsking] = useState(false);

  const set = useCallback(
    async (on: boolean) => {
      if (!on) return save(false);
      setAsking(true);
      const allowed = canDrawOverlays() || (await requestOverlayPermission().catch(() => false));
      setAsking(false);
      if (allowed) save(true);
      else showToast({ message: SETTINGS_COPY.floatOverAppsDenied });
    },
    [save],
  );

  return isOverlaySupported() ? { value, set, disabled: asking } : null;
}
