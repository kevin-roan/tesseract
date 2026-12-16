import { StyleSheet } from "react-native";

import { BorderWidth, Shadows, type Theme } from "@/theme";

export default function createStyles({ colors, spacing, radius }: Theme) {
  return StyleSheet.create({
    panel: {
      position: "absolute",
      top: 0,
      left: 0,
      justifyContent: "space-between",
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.md,
      borderRadius: radius.xl,
      borderWidth: BorderWidth.thin,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surfaceElevated,
      ...Shadows.level3,
    },
    top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
    name: { flexShrink: 1 },
    middle: { flexDirection: "row", alignItems: "center", gap: spacing.md },
    stat: { flex: 1 },
    actions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: spacing.sm },
    primary: { flex: 1 },
  });
}
