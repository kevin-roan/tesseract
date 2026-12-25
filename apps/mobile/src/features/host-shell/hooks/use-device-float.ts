import { useCallback, useEffect } from "react";

import { selectFloats, useFloatingScreenStore } from "@/features/floating-screen/store/floating-screen-store";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import type { HostDeviceKind } from "../types";

/** Floats a device of the active computer over the app; opening its full screen takes the floating one's place. */
export function useDeviceFloat(device: HostDeviceKind, serial = "") {
  const sandboxId = useSandboxStore((state) => state.activeId);
  const show = useFloatingScreenStore((state) => state.float);

  useEffect(() => {
    const floating = useFloatingScreenStore.getState();
    if (selectFloats(useSandboxStore.getState().activeId, serial, device)(floating)) floating.close();
  }, [device, serial]);

  return useCallback(
    (name: string) => {
      if (sandboxId) show({ sandboxId, device, source: serial, name, control: true });
    },
    [sandboxId, device, serial, show],
  );
}
