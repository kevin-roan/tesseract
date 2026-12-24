import { useCallback, useEffect, useMemo, useState } from "react";
import type { AccessibilityActionEvent, LayoutChangeEvent } from "react-native";
import { Gesture } from "react-native-gesture-handler";
import { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { fractionOf, SliderSize, snapTo, valueAt } from "./utils";

export type SliderOptions = {
  value: number;
  min: number;
  max: number;
  step: number;
  /** Once per drag, on release. */
  onChange: (value: number) => void;
  testID?: string;
};

/** Moves the thumb on the UI thread; React only hears about a new step, for the label, and the release. */
export function useSlider({ value, min, max, step, onChange, testID }: SliderOptions) {
  const range = useMemo(() => ({ min, max, step }), [min, max, step]);
  const [dragged, setDragged] = useState<number | null>(null);
  const width = useSharedValue(0);
  const picked = useSharedValue(value);

  useEffect(() => {
    picked.set(value);
  }, [value, picked]);

  const onLayout = useCallback((event: LayoutChangeEvent) => width.set(event.nativeEvent.layout.width), [width]);

  const commit = useCallback(
    (next: number) => {
      setDragged(null);
      if (next !== value) onChange(next);
    },
    [onChange, value],
  );
  const cancel = useCallback(() => {
    setDragged(null);
    picked.set(value);
  }, [picked, value]);

  // Sideways only, so a vertical drag that starts on the slider still scrolls the sheet.
  const pan = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-10, 10])
    .onUpdate((event) => {
      const next = valueAt(event.x, width.get(), range);
      if (next === picked.get()) return;
      picked.set(next);
      scheduleOnRN(setDragged, next);
    })
    .onEnd((_event, success) => {
      if (success) scheduleOnRN(commit, picked.get());
      else scheduleOnRN(cancel);
    });
  const tap = Gesture.Tap().onEnd((event, success) => {
    if (!success) return;
    const next = valueAt(event.x, width.get(), range);
    picked.set(next);
    scheduleOnRN(commit, next);
  });
  if (testID) pan.withTestId(`${testID}-pan`);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: fractionOf(picked.get(), range) * Math.max(0, width.get() - SliderSize.thumb) }],
  }));
  const fillStyle = useAnimatedStyle(() => ({
    width: fractionOf(picked.get(), range) * Math.max(0, width.get() - SliderSize.thumb) + SliderSize.thumb / 2,
  }));

  const onAccessibilityAction = useCallback(
    ({ nativeEvent }: AccessibilityActionEvent) => {
      const direction = nativeEvent.actionName === "increment" ? 1 : nativeEvent.actionName === "decrement" ? -1 : 0;
      const next = snapTo(value + direction * range.step, range);
      if (next !== value) onChange(next);
    },
    [onChange, range, value],
  );

  return { shown: dragged ?? value, gesture: Gesture.Race(pan, tap), onLayout, thumbStyle, fillStyle, onAccessibilityAction };
}
