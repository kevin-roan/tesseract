import { useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { useWindowDimensions } from "react-native";
import { Gesture } from "react-native-gesture-handler";
import { Extrapolation, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { ISLAND_CAPSULE_HEIGHT, ISLAND_CAPSULE_WIDTH, ISLAND_MERGE_SPAN } from "@/features/island/utils/constants";
import { useSettingsStore } from "@/features/settings/store/settings-store";
import { windowSpring } from "@/lib/motion";

import type { Frame, FrameBounds, WindowExit } from "../types";
import { WINDOW_CONTENT_FADE_END, WINDOW_DRAG_SLOP, WINDOW_MARGIN } from "../utils/constants";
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

  /** 0 in place, 1 grown away into the full app. */
  const exit = useSharedValue(0);
  const leaving = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (open) exit.set(0);
  }, [exit, open]);

  const finish = useCallback(() => {
    const done = leaving.current;
    leaving.current = null;
    done?.();
  }, []);

  /** Grows the window into the full app, or merges it into the chat button to close, then runs `done`. A second press while it leaves is ignored. */
  const leave = useCallback(
    (kind: WindowExit, done: () => void) => {
      if (leaving.current) return;
      leaving.current = done;
      const expands = kind === "expand";
      (expands ? exit : progress).set(
        withSpring(expands ? 1 : 0, windowSpring(kind), () => {
          scheduleOnRN(finish);
        }),
      );
    },
    [exit, progress, finish],
  );

  const shownFrame = useDerivedValue(() => liftFrame(frame.get(), bounds, keyboardTop.get() - WINDOW_MARGIN), [bounds]);

  // The box itself takes the button's size and place, so the two trade places without a jump.
  const style = useAnimatedStyle(() => {
    const shown = shownFrame.get();
    const p = progress.get();
    const gone = exit.get();
    const x = interpolate(p, [0, 1], [originX.get(), shown.x]);
    const y = interpolate(p, [0, 1], [originY.get(), shown.y]);
    return {
      width: interpolate(p, [0, 1], [ISLAND_CAPSULE_WIDTH, shown.width]),
      height: interpolate(p, [0, 1], [ISLAND_CAPSULE_HEIGHT, shown.height]),
      // Solid before the button starts to show through, so the pair never looks see-through.
      opacity: Math.max(0, Math.min(1, (2 * p) / ISLAND_MERGE_SPAN)) * (1 - gone),
      transform: [
        { translateX: interpolate(gone, [0, 1], [x, (width - shown.width) / 2]) },
        { translateY: interpolate(gone, [0, 1], [y, (height - shown.height) / 2]) },
        { scale: interpolate(gone, [0, 1], [1, width / Math.max(1, shown.width)]) },
      ],
    };
  }, [width, height]);

  /** Laid out at full size and scaled with the box, so nothing reflows on the way. */
  const content = useAnimatedStyle(() => {
    const shown = shownFrame.get();
    const p = progress.get();
    const boxWidth = interpolate(p, [0, 1], [ISLAND_CAPSULE_WIDTH, shown.width]);
    return {
      width: shown.width,
      height: shown.height,
      opacity: interpolate(p, [ISLAND_MERGE_SPAN, WINDOW_CONTENT_FADE_END], [0, 1], Extrapolation.CLAMP),
      transform: [{ scale: boxWidth / Math.max(1, shown.width) }],
    };
  });

  return { drag, resize, style, content, leave };
}
