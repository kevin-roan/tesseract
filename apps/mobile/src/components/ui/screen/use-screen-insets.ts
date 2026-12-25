import { useContext } from "react";
import { Platform } from "react-native";
import { useAnimatedStyle } from "react-native-reanimated";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { useKeyboardCover } from "@/hooks/use-keyboard-cover";
import { useTabBarSpace } from "@/hooks/use-tab-bar-space";

/**
 * Paddings of a screen: the tab bar, when there is one, already covers the bottom safe area and part of the keyboard.
 * The bottom one follows the keyboard on the UI thread, so it is a style rather than a number.
 * An iOS modal already starts below the status bar, so it takes no top inset.
 */
export function useScreenInsets(avoidKeyboard: boolean, modal = false) {
  const insets = useContext(SafeAreaInsetsContext);
  const tabBar = useTabBarSpace();
  const keyboard = useKeyboardCover(avoidKeyboard);
  const safeBottom = tabBar > 0 ? 0 : (insets?.bottom ?? 0);
  const bottomStyle = useAnimatedStyle(() => ({ paddingBottom: Math.max(safeBottom, keyboard.get() - tabBar) }), [safeBottom, tabBar]);
  return {
    top: modal && Platform.OS === "ios" ? 0 : (insets?.top ?? 0),
    left: insets?.left ?? 0,
    right: insets?.right ?? 0,
    bottomStyle,
  };
}
