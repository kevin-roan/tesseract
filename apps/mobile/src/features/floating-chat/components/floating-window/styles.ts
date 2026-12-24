import { StyleSheet } from "react-native";

import { BorderWidth, Shadows, type Theme } from "@/theme";

import { WINDOW_RESIZE_HANDLE } from "../../utils/constants";

export default function createStyles({ colors, radius, spacing }: Theme) {
  return StyleSheet.create({
    window: {
      position: "absolute",
      top: 0,
      left: 0,
      borderRadius: radius.sheet,
      borderCurve: "continuous",
      backgroundColor: colors.surfaceSunken,
      ...Shadows.level4,
    },
    concealed: { opacity: 0 },
    clip: {
      flex: 1,
      overflow: "hidden",
      borderRadius: radius.sheet,
      borderCurve: "continuous",
      borderWidth: BorderWidth.hairline,
      borderColor: colors.borderStrong,
    },
    content: { position: "absolute", top: 0, left: 0, transformOrigin: "top left" },
    resize: {
      position: "absolute",
      right: 0,
      bottom: 0,
      width: WINDOW_RESIZE_HANDLE,
      height: WINDOW_RESIZE_HANDLE,
      alignItems: "flex-end",
      justifyContent: "flex-end",
      padding: spacing.xs + spacing.xxs,
    },
  });
}
