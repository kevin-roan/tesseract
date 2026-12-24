import type { ReactNode } from "react";
import { useKeyboardHandler, type KeyboardHandler } from "react-native-keyboard-controller";
import { useSharedValue } from "react-native-reanimated";

import { KeyboardCoverContext } from "@/hooks/use-keyboard-cover";

/** One app-wide follower of the keyboard, so a screen or sheet that mounts while it is up starts in the right place. */
export default function KeyboardCoverProvider({ children }: { children: ReactNode }) {
  const cover = useSharedValue(0);
  const follow: NonNullable<KeyboardHandler["onMove"]> = (event) => {
    "worklet";
    cover.set(event.height);
  };
  useKeyboardHandler({ onMove: follow, onInteractive: follow, onEnd: follow }, []);
  return <KeyboardCoverContext.Provider value={cover}>{children}</KeyboardCoverContext.Provider>;
}
