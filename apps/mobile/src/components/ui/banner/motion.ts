import { Easing, ReduceMotion, withTiming, type EntryAnimationsValues, type ExitAnimationsValues } from "react-native-reanimated";

import { Timings } from "@/theme";

/** One linear slide for the bar and the screen under it, so they move together. */
export const BANNER_TIMING = { duration: Timings.bannerSlide, easing: Easing.linear, reduceMotion: ReduceMotion.Never };

export function bannerEntering({ targetHeight, targetOriginY }: EntryAnimationsValues) {
  "worklet";
  return {
    initialValues: { originY: targetOriginY - targetHeight },
    animations: { originY: withTiming(targetOriginY, BANNER_TIMING) },
  };
}

export function bannerExiting({ currentHeight, currentOriginY }: ExitAnimationsValues) {
  "worklet";
  return {
    initialValues: { originY: currentOriginY },
    animations: { originY: withTiming(currentOriginY - currentHeight, BANNER_TIMING) },
  };
}
