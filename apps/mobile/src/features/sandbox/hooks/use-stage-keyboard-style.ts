import { Platform } from "react-native";
import { useAnimatedStyle } from "react-native-reanimated";

import { useKeyboardCover } from "@/hooks/use-keyboard-cover";

/** Keeps a display stage above the phone keyboard. */
export function useStageKeyboardStyle(open: boolean, fullscreen: boolean, safeBottom: number) {
  const cover = useKeyboardCover();
  // Fullscreen already stops short of the home indicator; an open key bar clears it until the keyboard does.
  const covered = fullscreen ? safeBottom : 0;
  const resting = open && !fullscreen && Platform.OS === "ios" ? safeBottom : 0;
  return useAnimatedStyle(() => ({ paddingBottom: Math.max(resting, cover.get() - covered) }), [resting, covered]);
}
