import { useWindowDimensions } from "react-native";
import { useDerivedValue, type SharedValue } from "react-native-reanimated";

import { useKeyboardCover } from "@/hooks/use-keyboard-cover";

/** Where the keyboard's top edge is on screen; the bottom of the screen while it is down. */
export function useKeyboardTop(enabled: boolean): SharedValue<number> {
  const { height } = useWindowDimensions();
  const cover = useKeyboardCover(enabled);
  return useDerivedValue(() => height - cover.get(), [height]);
}
