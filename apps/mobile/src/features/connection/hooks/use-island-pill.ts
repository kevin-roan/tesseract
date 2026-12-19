import { useWindowDimensions } from "react-native";
import { Extrapolation, interpolate, useAnimatedStyle } from "react-native-reanimated";

import type { IslandFrame } from "../types";
import { ISLAND_RING, ISLAND_SCREEN_MARGIN, ISLAND_SIDE_WIDTH } from "../utils/constants";
import type { ConnectionMotion } from "./use-connection-motion";

/** The pill grows sideways out of the hardware island and folds back into it. */
export function useIslandPill(frame: IslandFrame, motion: ConnectionMotion) {
  const { width: screenWidth } = useWindowDimensions();
  const collapsed = frame.width + ISLAND_RING * 2;
  const expanded = Math.min(screenWidth - ISLAND_SCREEN_MARGIN * 2, collapsed + ISLAND_SIDE_WIDTH * 2);
  const side = (expanded - collapsed) / 2 + ISLAND_RING;
  const height = frame.height + ISLAND_RING * 2;
  const { progress, color, glow } = motion;

  const pill = useAnimatedStyle(() => {
    const opacity = interpolate(progress.value, [0, 0.15], [0, 1], Extrapolation.CLAMP);
    return {
      width: interpolate(progress.value, [0, 1], [collapsed, expanded]),
      opacity,
      borderColor: color.value,
      shadowColor: color.value,
      shadowOpacity: 0.9 * glow.value * opacity,
    };
  });

  const content = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.6, 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress.value, [0.6, 1], [0.85, 1], Extrapolation.CLAMP) }],
  }));

  return { pill, content, frame: { top: frame.top - ISLAND_RING, height, side } };
}
