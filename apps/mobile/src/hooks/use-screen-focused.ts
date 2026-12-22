import { useCallback, useContext, useSyncExternalStore } from "react";
import { NavigationContext } from "expo-router/react-navigation";

/** Like `useIsFocused`, but true outside a screen: app-wide hosts and the floating chat window have no navigator above them. */
export function useScreenFocused(): boolean {
  const navigation = useContext(NavigationContext);
  const subscribe = useCallback(
    (onChange: () => void) => {
      const unsubscribe = [navigation?.addListener("focus", onChange), navigation?.addListener("blur", onChange)];
      return () => unsubscribe.forEach((stop) => stop?.());
    },
    [navigation],
  );
  const read = useCallback(() => navigation?.isFocused() ?? true, [navigation]);
  return useSyncExternalStore(subscribe, read, read);
}
