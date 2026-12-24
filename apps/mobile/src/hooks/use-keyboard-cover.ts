import { createContext, useContext } from "react";
import { useDerivedValue, useSharedValue, type SharedValue } from "react-native-reanimated";

export const KeyboardCoverContext = createContext<SharedValue<number> | null>(null);

/**
 * How far the keyboard covers the bottom of the window, frame by frame on the UI thread, so whatever reads it
 * moves with the keyboard itself. 0 while disabled, or outside the provider.
 */
export function useKeyboardCover(enabled = true): SharedValue<number> {
  const cover = useContext(KeyboardCoverContext);
  return useDerivedValue(() => (enabled && cover ? cover.get() : 0), [enabled, cover]);
}
