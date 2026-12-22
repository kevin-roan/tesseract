import { StyleSheet } from "react-native";
import type { EdgeInsets } from "react-native-safe-area-context";

import type { Theme } from "@/theme";

export default function createStyles({ colors, spacing }: Theme, safeArea: EdgeInsets) {
  return StyleSheet.create({
    bar: {
      gap: spacing.xs,
      paddingTop: spacing.sm,
      paddingBottom: safeArea.bottom + spacing.xs,
      paddingLeft: safeArea.left + spacing.md,
      paddingRight: safeArea.right + spacing.xs,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      backgroundColor: colors.background,
    },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    note: { flexShrink: 1 },
    toggle: { flex: 1 },
  });
}
