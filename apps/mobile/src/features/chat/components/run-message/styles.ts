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
      backgroundColor: colors.bubbleUser,
    },
    header: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    author: { flex: 1 },
    attachments: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  });
}
