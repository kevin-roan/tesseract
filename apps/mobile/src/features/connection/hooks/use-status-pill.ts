import { Extrapolation, interpolate, useAnimatedStyle } from "react-native-reanimated";

import { BAR_ENTER_OFFSET } from "../utils/constants";
import type { ConnectionMotion } from "./use-connection-motion";

/** The status-bar pill drops in from the top edge and lifts back out. */
export function useStatusPill({ progress, color, glow }: ConnectionMotion) {
  return useAnimatedStyle(() => {
    const opacity = interpolate(progress.value, [0, 0.5], [0, 1], Extrapolation.CLAMP);
    return {
      opacity,
      borderColor: color.value,
      shadowColor: color.value,
      shadowOpacity: 0.8 * glow.value * opacity,
      transform: [
        { translateY: interpolate(progress.value, [0, 1], [-BAR_ENTER_OFFSET, 0]) },
        { scale: interpolate(progress.value, [0, 1], [0.9, 1]) },
      ],
    };
  });
}
