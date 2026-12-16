import { StyleSheet } from "react-native";

import { BorderWidth, ControlHeight, DotSize, MinTouchTarget, Opacity, type Theme } from "@/theme";

export default function createStyles({ colors, radius, spacing }: Theme) {
  return StyleSheet.create({
    target: { width: MinTouchTarget, height: MinTouchTarget, alignItems: "center", justifyContent: "center" },
    compact: { width: ControlHeight.sm, height: ControlHeight.sm },
    face: { width: ControlHeight.sm + spacing.xs, height: ControlHeight.sm + spacing.xs, alignItems: "center", justifyContent: "center", borderRadius: radius.md },
    filled: { backgroundColor: colors.surfaceElevated, borderWidth: BorderWidth.thin, borderColor: colors.border },
    accent: { backgroundColor: colors.accent },
    active: { backgroundColor: colors.backgroundSelected },
    disabled: { opacity: Opacity.disabled },
    dot: {
      position: "absolute",
      top: spacing.sm,
      right: spacing.sm,
      width: DotSize.md,
      height: DotSize.md,
      borderRadius: radius.full,
      backgroundColor: colors.notification,
    },
  });
}
