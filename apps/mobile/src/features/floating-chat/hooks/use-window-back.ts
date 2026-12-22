import { useEffect } from "react";
import { BackHandler, Keyboard } from "react-native";

import { useFloatingChatStore } from "../store/floating-chat-store";

/** Android's back leaves the open chat, then folds the window; the keyboard goes down with it. */
export function useWindowBack(shown: boolean, onMinimize: () => void): void {
  useEffect(() => {
    if (!shown) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      const { runId, select } = useFloatingChatStore.getState();
      if (runId) select(null);
      else onMinimize();
      return true;
    });
    return () => {
      subscription.remove();
      Keyboard.dismiss();
    };
  }, [shown, onMinimize]);
}
