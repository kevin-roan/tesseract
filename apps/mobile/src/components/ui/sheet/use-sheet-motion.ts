import { useCallback, useEffect } from "react";
import { useWindowDimensions } from "react-native";
import { Gesture } from "react-native-gesture-handler";
import { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { motionTiming } from "@/lib/motion";
import { Durations } from "@/theme";

import { closesSheet } from "./utils";

/** Slides a sheet and fades its scrim with `visible`; dragging the handle down past the threshold closes it. */
export function useSheetMotion(visible: boolean, onClose: () => void) {
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  const drag = useSharedValue(0);
  const duration = reduced ? Durations.instant : Durations.slow;

  useEffect(() => {
    if (visible) drag.set(0);
    progress.set(withTiming(visible ? 1 : 0, motionTiming(duration)));
  }, [visible, progress, drag, duration]);

  const close = useCallback(() => onClose(), [onClose]);

  const pan = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .onUpdate((event) => {
      drag.set(Math.max(0, event.translationY));
    })
    .onEnd((event) => {
      if (closesSheet(event.translationY, event.velocityY)) scheduleOnRN(close);
      else drag.set(withTiming(0, motionTiming(Durations.fast)));
    });

  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * height * 0.6 + drag.value }],
    opacity: Math.min(1, progress.value * 3),
  }));

  return { pan, scrimStyle, sheetStyle, duration };
}
