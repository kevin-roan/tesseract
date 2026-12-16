import { useEffect, useState } from "react";

import { usePairingState } from "@/features/sandbox/hooks/use-pairing-state";
import { useFontStatus } from "@/hooks/use-font-status";
import { FONT_GRACE_MS } from "@/lib/launch";

/** Ready once the paired machines are known; fonts only get a short grace so the first frame never waits on them. */
export function useAppReady() {
  const { hydrated, paired } = usePairingState();
  const fontsLoaded = useFontStatus();
  const [graceOver, setGraceOver] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setGraceOver(true), FONT_GRACE_MS);
    return () => clearTimeout(timer);
  }, []);

  return { ready: hydrated && (fontsLoaded || graceOver), paired };
}
