import { useCallback } from "react";

import { selectFloats, useFloatingScreenStore } from "@/features/floating-screen/store/floating-screen-store";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

/** Floats a source of the active computer over the app. */
export function useDesktopFloat(source: string) {
  const sandboxId = useSandboxStore((state) => state.activeId);
  const floating = useFloatingScreenStore(selectFloats(sandboxId, source));
  const show = useFloatingScreenStore((state) => state.float);

  const float = useCallback(
    (name: string, control: boolean) => {
      if (sandboxId) show({ sandboxId, source, name, control });
    },
    [sandboxId, source, show],
  );

  return { floating, float };
}
