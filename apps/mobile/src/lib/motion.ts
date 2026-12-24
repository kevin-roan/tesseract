import { Easing, ReduceMotion, type WithTimingConfig } from "react-native-reanimated";

import { Durations, Easings, WINDOW_MOTION_MS } from "@/theme";

const [x1, y1, x2, y2] = Easings.standard;

/** The one curve every animation in the app moves on. */
export const MotionEasing = Easing.bezier(x1, y1, x2, y2);

/** The default is resolved in the body: the worklets plugin does not capture identifiers used in default parameters. */
export function motionTiming(duration?: number): WithTimingConfig {
  "worklet";
  return { duration: duration ?? Durations.normal, easing: MotionEasing, reduceMotion: ReduceMotion.System };
}

export const linearTiming = motionTiming;

/** Constant speed, for the floating windows: the steep standard curve makes their travel look like a jump. */
export function windowTiming(): WithTimingConfig {
  "worklet";
  return { duration: WINDOW_MOTION_MS, easing: Easing.linear, reduceMotion: ReduceMotion.System };
}
