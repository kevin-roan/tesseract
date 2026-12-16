import { useCallback } from "react";

import { useScrambleText } from "@/hooks/use-scramble-text";
import { playHaptic } from "@/lib/haptics";

export function useAppMark(name: string) {
  const { letters, playing, play } = useScrambleText(name);
  const decode = useCallback(() => {
    if (playing) return;
    playHaptic("selection");
    play();
  }, [playing, play]);
  return { letters, decode };
}
