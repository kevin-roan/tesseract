import { useCallback, useRef } from "react";
import { useNavigation, usePreventRemove } from "expo-router/react-navigation";

/**
 * Asks before the screen goes away, by button, gesture or hardware back. `release` lets the next navigation through,
 * for one that starts before `active` could turn off.
 */
export function useLeaveGuard(active: boolean, ask: () => Promise<boolean>): { release: () => void } {
  const navigation = useNavigation();
  const released = useRef(false);

  usePreventRemove(active, ({ data }) => {
    if (released.current) return navigation.dispatch(data.action);
    void ask().then((leave) => {
      if (leave) navigation.dispatch(data.action);
    });
  });

  const release = useCallback(() => {
    released.current = true;
  }, []);
  return { release };
}
