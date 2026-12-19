import { useEffect } from "react";
import { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

/** A steady rotation while `active`, for a "working on it" glyph. */
export function useSpin(active: boolean, durationMs: number) {
  const turn = useSharedValue(0);

  useEffect(() => {
    if (!active) {
      cancelAnimation(turn);
      turn.value = 0;
      return;
    }
    turn.value = withRepeat(withTiming(360, { duration: durationMs, easing: Easing.linear }), -1, false, undefined, ReduceMotion.System);
    return () => cancelAnimation(turn);
  }, [active, durationMs, turn]);

  return useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
}
