import { useEffect } from "react";
import { AppState } from "react-native";
import { cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";

import { windowSpring } from "@/lib/motion";

import { ISLAND_LAND_SQUASH, ISLAND_ORB_LIFT_SCALE } from "../utils/constants";

/**
 * Cross-fades the button at (`x`, `y`) with the window it opens into; `progress` is 1 while the window is open.
 * `span` is the share of the way, counted from the button, over which the button fades.
 */
export function useIslandMorph(open: boolean, x: SharedValue<number>, y: SharedValue<number>, lift: SharedValue<number>, span = 1) {
  const progress = useSharedValue(open ? 1 : 0);

  useEffect(() => {
    const target = open ? 1 : 0;
    // iOS pauses frames while the app is inactive, so an animation started then can freeze half way.
    if (AppState.currentState !== "active") {
      cancelAnimation(progress);
      progress.set(target);
      return;
    }
    progress.set(withSpring(target, windowSpring(open ? "open" : "close")));
  }, [open, progress]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      cancelAnimation(progress);
      progress.set(open ? 1 : 0);
    });
    return () => subscription.remove();
  }, [open, progress]);

  const button = useAnimatedStyle(() => {
    const p = progress.get();
    // The closing spring dips below 0: the button gives under the window landing on it, then springs back.
    const landing = 1 + Math.min(0, p) * ISLAND_LAND_SQUASH;
    return {
      opacity: 1 - Math.max(0, Math.min(1, p / span)),
      transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: (1 + (ISLAND_ORB_LIFT_SCALE - 1) * lift.get()) * landing }],
    };
  }, [span]);

  return { button, progress };
}
