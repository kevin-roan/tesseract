import { useContext } from "react";
import { useWindowDimensions } from "react-native";
import { useAnimatedStyle } from "react-native-reanimated";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { useKeyboardCover } from "@/hooks/use-keyboard-height";
import { ShellSize } from "@/theme";

const TOP_GAP = 8;

/**
 * Keeps a sheet's content above the iOS keyboard, following it on the UI thread. The sheet grows by what the
 * keyboard covers, up to the status bar; past that its body scrolls.
 */
export function useSheetInsets(avoidKeyboard: boolean) {
  // Insets from the app's provider: inside an edge-to-edge Modal a SafeAreaView can read 0 and hide rows under the navigation bar.
  const insets = useContext(SafeAreaInsetsContext);
  const { height } = useWindowDimensions();
  const keyboard = useKeyboardCover(avoidKeyboard);
  const safeBottom = insets?.bottom ?? 0;
  const restHeight = height * ShellSize.sheetMaxHeightRatio;
  const fullHeight = Math.max(height - (insets?.top ?? 0) - TOP_GAP, restHeight);

  const sizeStyle = useAnimatedStyle(() => ({ maxHeight: Math.min(restHeight + keyboard.get(), fullHeight) }), [restHeight, fullHeight]);
  const bottomStyle = useAnimatedStyle(() => ({ paddingBottom: Math.max(safeBottom, keyboard.get()) }), [safeBottom]);

  return { sizeStyle, bottomStyle };
}
