import { StyleSheet } from "react-native";

import { WINDOW_RESIZE_HANDLE } from "@/features/floating-chat/utils/constants";
import { BorderWidth, Shadows, type Theme } from "@/theme";

export default function createStyles({ colors, radius, spacing }: Theme) {
  return StyleSheet.create({
    window: {
      position: "absolute",
      top: 0,
      left: 0,
      borderRadius: radius.lg,
      borderCurve: "continuous",
      backgroundColor: colors.surfaceSunken,
      ...Shadows.level4,
    },
    clip: {
      flex: 1,
      overflow: "hidden",
      borderRadius: radius.lg,
      borderCurve: "continuous",
      borderWidth: BorderWidth.hairline,
      borderColor: colors.borderStrong,
    },
    picture: { flex: 1, overflow: "hidden" },
    resize: {
      position: "absolute",
      right: 0,
      bottom: 0,
      width: WINDOW_RESIZE_HANDLE,
      height: WINDOW_RESIZE_HANDLE,
      alignItems: "flex-end",
      justifyContent: "flex-end",
      padding: spacing.xs,
    },
  });
}
