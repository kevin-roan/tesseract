import { useContext } from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { useKeyboardHeight } from "@/hooks/use-keyboard-height";
import { useTabBarSpace } from "@/hooks/use-tab-bar-space";

/** Paddings of a screen: the tab bar, when there is one, already covers the bottom safe area and part of the keyboard. */
export function useScreenInsets(avoidKeyboard: boolean) {
  const insets = useContext(SafeAreaInsetsContext);
  const tabBar = useTabBarSpace();
  const keyboard = useKeyboardHeight(avoidKeyboard);
  const bottom = tabBar > 0 ? 0 : (insets?.bottom ?? 0);
  return {
    top: insets?.top ?? 0,
    left: insets?.left ?? 0,
    right: insets?.right ?? 0,
    bottom: keyboard > 0 ? Math.max(0, keyboard - tabBar) : bottom,
  };
}
