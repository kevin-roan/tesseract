import { StyleSheet } from "react-native";

import { BorderWidth, type Theme } from "@/theme";

export default function createStyles({ colors, spacing, radius }: Theme) {
  return StyleSheet.create({
    card: {
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
    },
    header: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    item: { gap: spacing.xs },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs },
    command: { flex: 1 },
    log: {
      maxHeight: 240,
      overflow: "hidden",
      padding: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.codeBackground,
    },
  });
}
