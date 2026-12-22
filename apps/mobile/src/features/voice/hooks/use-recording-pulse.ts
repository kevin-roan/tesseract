import { useEffect } from "react";
import {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { RECORDING_PULSE } from "../utils/constants";

export function useRecordingPulse() {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduced) return;
    const timing = { duration: RECORDING_PULSE.duration / 2, easing: Easing.inOut(Easing.ease) };
    opacity.set(withRepeat(withTiming(RECORDING_PULSE.floor, timing), -1, true));
    return () => {
      cancelAnimation(opacity);
      opacity.set(1);
    };
  }, [reduced, opacity]);

  return useAnimatedStyle(() => ({ opacity: opacity.value }));
}
