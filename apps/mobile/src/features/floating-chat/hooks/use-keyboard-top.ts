import { useEffect } from "react";
import { Keyboard, Platform, useWindowDimensions } from "react-native";
import { useDerivedValue, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";

import { useKeyboardCover } from "@/hooks/use-keyboard-height";
import { motionTiming } from "@/lib/motion";

/** Where the keyboard's top edge is on screen; the bottom of the screen while it is down. */
export function useKeyboardTop(enabled: boolean): SharedValue<number> {
  const { height } = useWindowDimensions();
  const ios = useKeyboardCover(enabled);
  const android = useSharedValue(0);

  useEffect(() => {
    if (Platform.OS === "ios" || !enabled) {
      android.set(0);
      return;
    }
    const show = Keyboard.addListener("keyboardDidShow", ({ endCoordinates }) => android.set(withTiming(Math.max(0, height - endCoordinates.screenY), motionTiming())));
    const hide = Keyboard.addListener("keyboardDidHide", () => android.set(withTiming(0, motionTiming())));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [enabled, height, android]);

  return useDerivedValue(() => height - Math.max(ios.get(), android.get()), [height]);
}
