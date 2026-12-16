import { StyleSheet } from "react-native";

import { MinTouchTarget, type Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    row: { minHeight: MinTouchTarget, gap: spacing.xs, paddingVertical: spacing.md, paddingHorizontal: spacing.base },
    top: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    labels: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  });
}
