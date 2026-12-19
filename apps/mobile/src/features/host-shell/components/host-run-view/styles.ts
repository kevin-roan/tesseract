import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing, colors, radius, text }: Theme) {
  return StyleSheet.create({
    body: { gap: spacing.md },
    actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
    log: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.xxs },
    line: { ...text.code, color: colors.textSecondary },
  });
}
