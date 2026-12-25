import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { BackHandler } from "react-native";
import { useIsFocused, useNavigation } from "expo-router";

import { useIslandStore } from "@/features/island/store/island-store";

/**
 * Full-screen state for a remote surface; Android's back button leaves full screen first. While on, the
 * home indicator (iOS) and the navigation bar (Android) hide and the floating chat button hide so only the
 * remote screen shows.
 */
export function useFullscreen() {
  const navigation = useNavigation();
  const focused = useIsFocused();
  const setImmersive = useIslandStore((state) => state.setImmersive);
  const [fullscreen, setFullscreen] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ autoHideHomeIndicator: fullscreen, navigationBarHidden: fullscreen });
  }, [navigation, fullscreen]);

  useEffect(() => {
    if (!fullscreen || !focused) return;
    setImmersive(true);
    return () => setImmersive(false);
  }, [fullscreen, focused, setImmersive]);

  useEffect(() => {
    if (!fullscreen) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      setFullscreen(false);
      return true;
    });
    return () => subscription.remove();
  }, [fullscreen]);

  const enter = useCallback(() => setFullscreen(true), []);
  const exit = useCallback(() => setFullscreen(false), []);

  return { fullscreen, enter, exit };
}
