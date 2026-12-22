import { useCallback, useContext, useEffect, useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { Gesture } from "react-native-gesture-handler";
import { useDerivedValue, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import type { OrbDock } from "@/features/island/types";
import { ISLAND_ORB_BOTTOM_CLEARANCE, ISLAND_ORB_DRAG_SLOP, ISLAND_ORB_FLING_PROJECTION } from "@/features/island/utils/constants";
import { dockPoint, nearestDock, type OrbBounds } from "@/features/island/utils/placement";
import { useAppTheme } from "@/hooks/use-app-theme";
import { playHaptic } from "@/lib/haptics";
import { motionTiming } from "@/lib/motion";
import { Durations } from "@/theme";

import { useFloatingScreenStore } from "../store/floating-screen-store";
import { BUBBLE_SIZE } from "../utils/constants";

/** Drags and flings the bubble; on release it docks to the nearest edge. `y` stays above `limit`, `lift` rises while it is held. */
export function useBubbleDrag(enabled: boolean, limit: SharedValue<number>) {
  const { spacing } = useAppTheme();
  const insets = useContext(SafeAreaInsetsContext);
  const { width, height } = useWindowDimensions();
  const dock = useFloatingScreenStore((state) => state.dock);
  const setDock = useFloatingScreenStore((state) => state.setDock);
  const top = insets?.top ?? 0;
  const right = insets?.right ?? 0;
  const bottom = insets?.bottom ?? 0;
  const left = insets?.left ?? 0;

  const bounds = useMemo<OrbBounds>(
    () => ({
      left: left + spacing.sm,
      right: width - right - spacing.sm - BUBBLE_SIZE,
      top: top + spacing.sm,
      bottom: height - bottom - ISLAND_ORB_BOTTOM_CLEARANCE - BUBBLE_SIZE,
    }),
    [spacing.sm, width, height, top, right, bottom, left],
  );

  const home = useMemo(() => dockPoint(dock, bounds), [dock, bounds]);
  const x = useSharedValue(home.x);
  const restY = useSharedValue(home.y);
  const y = useDerivedValue(() => Math.max(top, Math.min(restY.get(), limit.get() - BUBBLE_SIZE)), [top]);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const lift = useSharedValue(0);
  const target = useSharedValue(home);

  useEffect(() => {
    const { x: headedX, y: headedY } = target.get();
    if (headedX === home.x && headedY === home.y) return;
    target.set(home);
    x.set(withTiming(home.x, motionTiming(Durations.slow)));
    restY.set(withTiming(home.y, motionTiming(Durations.slow)));
  }, [home, x, restY, target]);

  const settle = useCallback(
    (next: OrbDock) => {
      playHaptic("selection");
      setDock(next);
    },
    [setDock],
  );

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .minDistance(ISLAND_ORB_DRAG_SLOP)
        .onStart(() => {
          startX.set(x.get());
          startY.set(y.get());
          lift.set(withTiming(1, motionTiming(Durations.fast)));
          scheduleOnRN(playHaptic, "tap");
        })
        .onUpdate(({ translationX, translationY }) => {
          x.set(Math.min(Math.max(startX.get() + translationX, 0), width - BUBBLE_SIZE));
          restY.set(Math.min(Math.max(startY.get() + translationY, top), height - BUBBLE_SIZE));
        })
        .onEnd(({ velocityX, velocityY }) => {
          const dropped = { x: x.get() + velocityX * ISLAND_ORB_FLING_PROJECTION, y: y.get() + velocityY * ISLAND_ORB_FLING_PROJECTION };
          const next = nearestDock(dropped, bounds);
          const point = dockPoint(next, bounds);
          target.set(point);
          x.set(withTiming(point.x, motionTiming(Durations.slow)));
          restY.set(withTiming(point.y, motionTiming(Durations.slow)));
          scheduleOnRN(settle, next);
        })
        .onFinalize(() => {
          lift.set(withTiming(0, motionTiming(Durations.fast)));
        }),
    [enabled, x, y, restY, startX, startY, lift, target, bounds, width, height, top, settle],
  );

  return { pan, x, y, lift };
}
