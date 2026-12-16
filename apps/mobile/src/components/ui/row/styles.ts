import { StyleSheet } from "react-native";

import { IconSize, MinTouchTarget, Opacity, type Theme } from "@/theme";

export default function createStyles({ colors, spacing }: Theme) {
  return StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      minHeight: MinTouchTarget,
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.sm + spacing.xxs,
    },
    selected: { backgroundColor: colors.backgroundSelected },
    disabled: { opacity: Opacity.disabled },
    leading: { minWidth: IconSize.md, alignItems: "center" },
    body: { flex: 1, gap: spacing.xxs },
    titleLine: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    title: { flex: 1 },
    trailing: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flexShrink: 0, maxWidth: "50%" },
    value: { flexShrink: 1 },
  });
}
