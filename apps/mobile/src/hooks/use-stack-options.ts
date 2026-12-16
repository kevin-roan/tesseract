import { useMemo } from "react";
import type { ComponentProps } from "react";
import type { Stack } from "expo-router";
import { useReducedMotion } from "react-native-reanimated";

import { useAppTheme } from "@/hooks/use-app-theme";
import { Durations } from "@/theme";

type StackOptions = ComponentProps<typeof Stack>["screenOptions"];

/** Root stack: no native header, a short push (instant under reduced motion), and the app's own canvas behind it. */
export function useStackOptions(): StackOptions {
  const { colors } = useAppTheme();
  const reduced = useReducedMotion();

  return useMemo(
    () => ({
      headerShown: false,
      orientation: "portrait_up",
      animation: reduced ? "none" : "simple_push",
      animationDuration: Durations.normal,
      contentStyle: { backgroundColor: colors.background },
    }),
    [colors.background, reduced],
  );
}
