import { StyleSheet } from "react-native";

import { BorderWidth, Shadows, type Theme } from "@/theme";

import { BUBBLE_SIZE } from "../../utils/constants";

export default function createStyles({ colors, spacing }: Theme) {
  return StyleSheet.create({
    bubble: {
      position: "absolute",
      top: 0,
      left: 0,
      width: BUBBLE_SIZE,
      height: BUBBLE_SIZE,
      borderRadius: BUBBLE_SIZE / 2,
      borderWidth: BorderWidth.hairline,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surfaceSunken,
      ...Shadows.level2,
    },
    fill: { flex: 1 },
    press: { flex: 1, alignItems: "center", justifyContent: "center" },
    status: { position: "absolute", right: spacing.sm, bottom: spacing.sm },
  });
}
