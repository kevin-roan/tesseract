import { useContext, useEffect, useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { Gesture } from "react-native-gesture-handler";
import { interpolate, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import type { WindowOrigin } from "@/features/floating-chat/hooks/use-window-frame";
import type { FrameBounds } from "@/features/floating-chat/types";
import { WINDOW_DRAG_SLOP, WINDOW_ENTER_SCALE, WINDOW_FADE_SPAN, WINDOW_MARGIN } from "@/features/floating-chat/utils/constants";

import { useFloatingScreenStore } from "../store/floating-screen-store";
import { BUBBLE_SIZE } from "../utils/constants";
import { defaultScreenFrame, liftScreen, moveScreen, resizeScreen, screenRect } from "../utils/frame";

/** Position and size of the window: moved by its header, sized by its corner in the picture's shape, kept above `limit`. */
export function useScreenFrame(enabled: boolean, aspect: number, origin: WindowOrigin, limit: SharedValue<number>) {
  const insets = useContext(SafeAreaInsetsContext);
  const { width, height } = useWindowDimensions();
  const saved = useFloatingScreenStore((state) => state.frame);
  const save = useFloatingScreenStore((state) => state.setFrame);
  const { progress, x: originX, y: originY } = origin;

  const bounds = useMemo<FrameBounds>(
    () => ({
      left: (insets?.left ?? 0) + WINDOW_MARGIN,
      top: (insets?.top ?? 0) + WINDOW_MARGIN,
      right: width - (insets?.right ?? 0) - WINDOW_MARGIN,
      bottom: height - (insets?.bottom ?? 0) - WINDOW_MARGIN,
    }),
    [insets, width, height],
  );
  const home = useMemo(() => saved ?? defaultScreenFrame(aspect, bounds), [saved, aspect, bounds]);
  const frame = useSharedValue(home);
  const start = useSharedValue(screenRect(home, aspect, bounds));

  useEffect(() => {
    frame.set(home);
  }, [frame, home]);

  const drag = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .minDistance(WINDOW_DRAG_SLOP)
        .onStart(() => {
          const rect = screenRect(frame.get(), aspect, bounds);
          start.set({ ...rect, y: liftScreen(rect, bounds, limit.get()).y });
        })
        .onUpdate(({ translationX, translationY }) => {
          frame.set(moveScreen(start.get(), frame.get().width, translationX, translationY, aspect, bounds));
        })
        .onEnd(() => scheduleOnRN(save, frame.get())),
    [enabled, frame, start, aspect, bounds, limit, save],
  );

  const resize = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .onStart(() => {
          const rect = screenRect(frame.get(), aspect, bounds);
          start.set({ ...rect, y: liftScreen(rect, bounds, limit.get()).y });
        })
        .onUpdate(({ translationX, translationY }) => {
          frame.set(resizeScreen(start.get(), translationX, translationY, aspect, bounds));
        })
        .onEnd(() => scheduleOnRN(save, frame.get())),
    [enabled, frame, start, aspect, bounds, limit, save],
  );

  const style = useAnimatedStyle(() => {
    const shown = liftScreen(screenRect(frame.get(), aspect, bounds), bounds, limit.get());
    const p = progress.get();
    const fromX = originX.get() + (BUBBLE_SIZE - shown.width) / 2;
    const fromY = originY.get() + (BUBBLE_SIZE - shown.height) / 2;
    return {
      width: shown.width,
      height: shown.height,
      opacity: Math.max(0, Math.min(1, p / WINDOW_FADE_SPAN)),
      transform: [
        { translateX: interpolate(p, [0, 1], [fromX, shown.x]) },
        { translateY: interpolate(p, [0, 1], [fromY, shown.y]) },
        { scale: interpolate(p, [0, 1], [WINDOW_ENTER_SCALE, 1]) },
      ],
    };
  }, [aspect, bounds]);

  return { drag, resize, style };
}
