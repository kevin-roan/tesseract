import { useIslandStore } from "@/features/island/store/island-store";

import { useFloatingScreenStore } from "../store/floating-screen-store";

export function useFloatingScreenHost() {
  const target = useFloatingScreenStore((state) => state.target);
  /** Out of sight while the screen under it is captured or something is attached. */
  const concealed = useIslandStore((state) => state.captureOpen || state.attachOpen);
  return { target, concealed };
}
