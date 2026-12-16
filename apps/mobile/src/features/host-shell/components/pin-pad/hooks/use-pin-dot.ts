import { useEffect } from "react";
import { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";

import { motionTiming } from "@/lib/motion";
import { Durations } from "@/theme";

/** Fill of one PIN dot: grows when a digit lands, shrinks away when it is deleted. */
export function usePinDot(filled: boolean) {
  const reduced = useReducedMotion();
  const fill = useSharedValue(filled ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      fill.set(filled ? 1 : 0);
      return;
    }
    fill.set(withTiming(filled ? 1 : 0, motionTiming(Durations.fastest)));
  }, [filled, reduced, fill]);

  return useAnimatedStyle(() => ({
    opacity: Math.min(fill.value, 1),
    transform: [{ scale: fill.value }],
  }));
}
