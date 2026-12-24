import { StyleSheet } from "react-native";

import { BorderWidth, MinTouchTarget, type Theme } from "@/theme";

export default function createStyles({ colors, spacing, radius }: Theme) {
  return StyleSheet.create({
    swatches: { flexDirection: "row", flexWrap: "wrap", padding: spacing.sm },
    target: { width: MinTouchTarget, height: MinTouchTarget, alignItems: "center", justifyContent: "center" },
    swatch: {
      width: spacing.xl,
      height: spacing.xl,
      borderRadius: radius.full,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
  });
}
