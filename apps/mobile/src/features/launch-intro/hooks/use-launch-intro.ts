import { useCallback, useEffect, useMemo, useState } from "react";
import { useWindowDimensions } from "react-native";
import { createPicture } from "@shopify/react-native-skia";
import { Easing, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { IntroMotion } from "@/theme";

import { createScene, drawScene } from "../utils/scene";

const END = (IntroMotion.form + IntroMotion.settle) / IntroMotion.form;

/** Plays once per cold start; a tap skips to the app, and reduced motion never shows it. */
export function useLaunchIntro() {
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [visible, setVisible] = useState(!reduced);
  const progress = useSharedValue(0);
  const opacity = useSharedValue(1);

  const scene = useMemo(() => (visible ? createScene(width, height) : null), [visible, width, height]);

  const leave = useCallback(() => {
    opacity.set(
      withTiming(0, { duration: IntroMotion.exit }, (finished) => {
        if (finished) scheduleOnRN(setVisible, false);
      }),
    );
  }, [opacity]);

  useEffect(() => {
    if (!visible) return;
    progress.set(
      withDelay(
        IntroMotion.delay,
        withTiming(END, { duration: IntroMotion.form + IntroMotion.settle, easing: Easing.linear }, (finished) => {
          if (finished) scheduleOnRN(leave);
        }),
      ),
    );
  }, [visible, progress, leave]);

  const picture = useDerivedValue(() =>
    createPicture((canvas) => {
      "worklet";
      if (scene) drawScene(canvas, scene, progress.value);
    }),
  );

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return { visible, picture, style, skip: leave };
}
