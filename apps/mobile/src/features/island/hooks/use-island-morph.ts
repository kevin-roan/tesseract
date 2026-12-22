import { useEffect } from "react";
import { AppState } from "react-native";
import { cancelAnimation, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";

import { motionTiming } from "@/lib/motion";
import { Durations } from "@/theme";

import { ISLAND_ORB_LIFT_SCALE } from "../utils/constants";

/** Cross-fades the chat button at (`x`, `y`) with the floating chat; `progress` is 1 while the chat is open. */
export function useIslandMorph(open: boolean, x: SharedValue<number>, y: SharedValue<number>, lift: SharedValue<number>) {
  const progress = useSharedValue(open ? 1 : 0);

  useEffect(() => {
    const target = open ? 1 : 0;
    // iOS pauses frames while the app is inactive, so an animation started then can freeze half way.
    if (AppState.currentState !== "active") {
      cancelAnimation(progress);
      progress.set(target);
      return;
    }
    progress.set(withTiming(target, motionTiming(open ? Durations.slow : Durations.normal)));
  }, [open, progress]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      cancelAnimation(progress);
      progress.set(open ? 1 : 0);
    });
    return () => subscription.remove();
  }, [open, progress]);

  const button = useAnimatedStyle(() => ({
    opacity: 1 - progress.get(),
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: 1 + (ISLAND_ORB_LIFT_SCALE - 1) * lift.get() }],
  }));

  return { button, progress };
}
