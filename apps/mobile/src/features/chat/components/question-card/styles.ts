import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ colors, spacing, radius }: Theme) {
  return StyleSheet.create({
    card: {
      flexShrink: 1,
      gap: spacing.md,
      padding: spacing.base,
      borderRadius: radius.card,
      borderCurve: "continuous",
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    scroll: { flexGrow: 0, flexShrink: 1 },
    question: { paddingBottom: spacing.sm },
    options: { gap: spacing.xs },
    option: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radius.md,
      borderCurve: "continuous",
    },
    checked: { backgroundColor: colors.backgroundSelected },
    optionText: { flex: 1, gap: spacing.xxs },
    actions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm },
  });
}
