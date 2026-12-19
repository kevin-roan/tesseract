import { useEffect, useState } from "react";
import {
  cancelAnimation,
  Easing,
  interpolateColor,
  ReduceMotion,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

import type { ConnectionPhase } from "../types";
import {
  ISLAND_COLLAPSE_MS,
  ISLAND_EXPAND_SPRING,
  ISLAND_GLOW_PULSE_MS,
  ISLAND_TONE_MS,
  PHASE_TONE_INDEX,
  TONE_SCALE,
} from "../utils/constants";

export type ConnectionMotion = {
  /** 0 folded away, 1 fully open; the spring overshoots a little. */
  progress: SharedValue<number>;
  /** The tone color, blended while it moves between red, yellow and green. */
  color: SharedValue<string>;
  /** Glow strength, breathing while there is a problem. */
  glow: SharedValue<number>;
  /** The last phase shown, kept while the island folds away. */
  shown: ConnectionPhase | null;
};

export function useConnectionMotion(phase: ConnectionPhase | null): ConnectionMotion {
  const [shown, setShown] = useState<ConnectionPhase | null>(phase);
  const progress = useSharedValue(0);
  const tone = useSharedValue<number>(phase ? PHASE_TONE_INDEX[phase] : 0);
  const glow = useSharedValue(1);
  const visible = phase !== null;

  if (phase && phase !== shown) setShown(phase);

  useEffect(() => {
    progress.value = visible
      ? withSpring(1, { ...ISLAND_EXPAND_SPRING, reduceMotion: ReduceMotion.System })
      : withTiming(0, { duration: ISLAND_COLLAPSE_MS, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.System });
  }, [visible, progress]);

  useEffect(() => {
    if (!phase) return;
    tone.value = withTiming(PHASE_TONE_INDEX[phase], { duration: ISLAND_TONE_MS, easing: Easing.out(Easing.cubic) });
  }, [phase, tone]);

  useEffect(() => {
    cancelAnimation(glow);
    if (phase === "offline" || phase === "reconnecting") {
      const half = { duration: ISLAND_GLOW_PULSE_MS, easing: Easing.inOut(Easing.sin) };
      glow.value = withRepeat(withSequence(withTiming(0.4, half), withTiming(1, half)), -1, false, undefined, ReduceMotion.System);
    } else glow.value = withTiming(1, { duration: ISLAND_TONE_MS });
  }, [phase, glow]);

  const color = useDerivedValue(() => interpolateColor(tone.value, [0, 1, 2], TONE_SCALE));

  return { progress, color, glow, shown };
}
