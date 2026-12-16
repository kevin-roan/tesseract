import { useContext, useEffect } from "react";
import { AppState, useWindowDimensions } from "react-native";
import { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { useAppTheme } from "@/hooks/use-app-theme";
import { motionTiming } from "@/lib/motion";
import { Durations } from "@/theme";

import { ISLAND_CAPSULE_HEIGHT, ISLAND_ORB_LIFT_SCALE, ISLAND_PANEL_ENTER_SCALE, ISLAND_PANEL_MAX_WIDTH } from "../utils/constants";

/** Cross-fades the capsule at (`x`, `y`) with the panel, which opens away from the nearest edge and stays inside the safe area. */
export function useIslandMorph(expanded: boolean, x: SharedValue<number>, y: SharedValue<number>, lift: SharedValue<number>, panelHeight: number) {
  const theme = useAppTheme();
  const insets = useContext(SafeAreaInsetsContext);
  const { width, height } = useWindowDimensions();
  const progress = useSharedValue(expanded ? 1 : 0);

  useEffect(() => {
    const target = expanded ? 1 : 0;
    // iOS pauses frames while the app is inactive, so an animation started then can freeze half way.
    if (AppState.currentState !== "active") {
      cancelAnimation(progress);
      progress.set(target);
      return;
    }
    progress.set(withTiming(target, motionTiming(expanded ? Durations.normal : Durations.fast)));
  }, [expanded, progress]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      cancelAnimation(progress);
      progress.set(expanded ? 1 : 0);
    });
    return () => subscription.remove();
  }, [expanded, progress]);

  const panelWidth = Math.min(width - theme.spacing.base * 2, ISLAND_PANEL_MAX_WIDTH);
  const panelX = (width - panelWidth) / 2;
  const minTop = (insets?.top ?? 0) + theme.spacing.sm;
  const maxTop = height - (insets?.bottom ?? 0) - theme.spacing.base - panelHeight;

  const capsule = useAnimatedStyle(() => ({
    opacity: 1 - progress.get(),
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: 1 + (ISLAND_ORB_LIFT_SCALE - 1) * lift.get() }],
  }));

  const panel = useAnimatedStyle(() => {
    const p = progress.get();
    const top = y.get();
    const below = top + ISLAND_CAPSULE_HEIGHT / 2 < height / 2;
    return {
      opacity: p,
      transform: [
        { translateX: panelX },
        { translateY: below ? Math.min(top, maxTop) : Math.max(top + ISLAND_CAPSULE_HEIGHT - panelHeight, minTop) },
        { scale: interpolate(p, [0, 1], [ISLAND_PANEL_ENTER_SCALE, 1]) },
      ],
    };
  });

  return { capsule, panel, panelWidth, panelHeight };
}
