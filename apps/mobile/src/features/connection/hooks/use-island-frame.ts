import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { IslandFrame } from "../types";
import { DYNAMIC_ISLAND_HEIGHT, DYNAMIC_ISLAND_INSET_OFFSET, DYNAMIC_ISLAND_MIN_INSET, DYNAMIC_ISLAND_WIDTH } from "../utils/constants";

/** The hardware Dynamic Island's frame, or `null` on devices without one (notch, Android, iPad). */
export function useIslandFrame(): IslandFrame | null {
  const { top } = useSafeAreaInsets();
  if (Platform.OS !== "ios" || Platform.isPad || top < DYNAMIC_ISLAND_MIN_INSET) return null;
  return { top: top - DYNAMIC_ISLAND_INSET_OFFSET, width: DYNAMIC_ISLAND_WIDTH, height: DYNAMIC_ISLAND_HEIGHT };
}
