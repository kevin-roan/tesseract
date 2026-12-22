import { StyleSheet } from "react-native";

import { ControlHeight, type Theme } from "@/theme";

export default function createStyles({ colors, spacing, radius }: Theme) {
  return StyleSheet.create({
    bar: {
      flexDirection: "row",
      alignItems: "center",
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      backgroundColor: colors.background,
    },
    keys: { flex: 1 },
    content: { alignItems: "center", gap: spacing.xs, padding: spacing.xs },
    key: {
      minWidth: ControlHeight.md,
      height: ControlHeight.md,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: colors.backgroundElement,
    },
    held: { backgroundColor: colors.accent },
  });
}
