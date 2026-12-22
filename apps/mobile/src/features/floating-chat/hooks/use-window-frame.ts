import { useCallback, useContext, useEffect, useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { Gesture } from "react-native-gesture-handler";
import { interpolate, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { ISLAND_CAPSULE_HEIGHT, ISLAND_CAPSULE_WIDTH } from "@/features/island/utils/constants";
import { useSettingsStore } from "@/features/settings/store/settings-store";

import type { Frame, FrameBounds } from "../types";
import { WINDOW_DRAG_SLOP, WINDOW_ENTER_SCALE, WINDOW_MARGIN } from "../utils/constants";
import { defaultFrame, fitFrame, liftFrame, resizeFrame } from "../utils/frame";
import { useKeyboardTop } from "./use-keyboard-top";

export type WindowOrigin = {
  /** 0 on the chat button, 1 fully open. */
  progress: SharedValue<number>;
  /** Top left of the chat button. */
  x: SharedValue<number>;
  y: SharedValue<number>;
};

/** Position and size of the in-app window: moved by its header, sized by its corner, kept clear of the notch and keyboard. */
export function useWindowFrame(open: boolean, origin: WindowOrigin) {
  const insets = useContext(SafeAreaInsetsContext);
  const { width, height } = useWindowDimensions();
  const saved = useSettingsStore((state) => state.floatingFrame);
  const save = useSettingsStore((state) => state.setFloatingFrame);
  const keyboardTop = useKeyboardTop(open);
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
  const home = useMemo(() => (saved ? fitFrame(saved, bounds) : defaultFrame(bounds)), [saved, bounds]);
  const frame = useSharedValue(home);
  const start = useSharedValue(home);

  useEffect(() => {
    frame.set(home);
  }, [frame, home]);

  const settle = useCallback((next: Frame) => save(next), [save]);

  const drag = useMemo(
    () =>
      Gesture.Pan()
        .enabled(open)
        .minDistance(WINDOW_DRAG_SLOP)
        .onStart(() => {
          const shown = liftFrame(frame.get(), bounds, keyboardTop.get() - WINDOW_MARGIN);
          start.set({ ...frame.get(), y: shown.y });
        })
        .onUpdate(({ translationX, translationY }) => {
          const from = start.get();
          frame.set(fitFrame({ ...from, x: from.x + translationX, y: from.y + translationY }, bounds));
        })
        .onEnd(() => scheduleOnRN(settle, frame.get())),
    [open, frame, start, bounds, keyboardTop, settle],
  );

  const resize = useMemo(
    () =>
      Gesture.Pan()
        .enabled(open)
        .onStart(() => start.set(frame.get()))
        .onUpdate(({ translationX, translationY }) => {
          frame.set(resizeFrame(start.get(), translationX, translationY, bounds));
        })
        .onEnd(() => scheduleOnRN(settle, frame.get())),
    [open, frame, start, bounds, settle],
  );

  const style = useAnimatedStyle(() => {
    const shown = liftFrame(frame.get(), bounds, keyboardTop.get() - WINDOW_MARGIN);
    const p = progress.get();
    const fromX = originX.get() + ISLAND_CAPSULE_WIDTH / 2 - shown.width / 2;
    const fromY = originY.get() + ISLAND_CAPSULE_HEIGHT / 2 - shown.height / 2;
    return {
      width: shown.width,
      height: shown.height,
      opacity: p,
      transform: [
        { translateX: interpolate(p, [0, 1], [fromX, shown.x]) },
        { translateY: interpolate(p, [0, 1], [fromY, shown.y]) },
        { scale: interpolate(p, [0, 1], [WINDOW_ENTER_SCALE, 1]) },
      ],
    };
  }, [bounds]);

  return { drag, resize, style };
}
