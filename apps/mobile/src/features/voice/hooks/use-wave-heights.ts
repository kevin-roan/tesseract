import { useEffect, useMemo } from "react";
import {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

import { LIVE_WAVE } from "../utils/constants";

const BAR_TIMING = { duration: LIVE_WAVE.duration, easing: Easing.bezier(...LIVE_WAVE.easing) };

export type WaveHeights = {
  from: SharedValue<number[]>;
  to: SharedValue<number[]>;
  progress: SharedValue<number>;
};

/**
 * Bar heights for a waveform, eased together by one timing per update so
 * each new meter reading glides every bar in place without re-rendering them.
 */
export function useWaveHeights(heights: number[], animated: boolean): WaveHeights {
  const reduced = useReducedMotion();
  const from = useSharedValue(heights);
  const to = useSharedValue(heights);
  const progress = useSharedValue(1);

  useEffect(() => {
    if (!animated || reduced) {
      from.set(heights);
      to.set(heights);
      progress.set(1);
      return;
    }
    const shown = progress.get();
    const previous = from.get();
    const target = to.get();
    from.set(
      heights.map((height, index) => {
        const start = previous[index] ?? height;
        return start + ((target[index] ?? height) - start) * shown;
      }),
    );
    to.set(heights);
    progress.set(0);
    progress.set(withTiming(1, BAR_TIMING));
  }, [from, to, progress, heights, animated, reduced]);

  return useMemo(() => ({ from, to, progress }), [from, to, progress]);
}

export function useBarHeight(wave: WaveHeights, index: number) {
  const { from, to, progress } = wave;

  return useAnimatedStyle(() => {
    const target = to.value[index] ?? 0;
    const start = from.value[index] ?? target;
    return { height: start + (target - start) * progress.value };
  });
}
