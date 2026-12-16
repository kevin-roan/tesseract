import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing, colors, radius }: Theme) {
  return StyleSheet.create({
    list: { paddingBottom: spacing.xl },
    file: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      marginTop: spacing.sm,
      backgroundColor: colors.surfaceElevated,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    fileName: { flex: 1 },
    hunk: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, backgroundColor: colors.diffHunkBg },
    note: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
    line: { flexDirection: "row", paddingRight: spacing.sm },
    add: { backgroundColor: colors.diffAddBg },
    del: { backgroundColor: colors.diffDelBg },
    addGutter: { backgroundColor: colors.diffAddGutter },
    delGutter: { backgroundColor: colors.diffDelGutter },
    number: { width: 40, textAlign: "right", paddingRight: spacing.xs },
    marker: { width: 14, textAlign: "center" },
    text: { flex: 1 },
    stats: { flexDirection: "row", gap: spacing.xs },
    banner: { padding: spacing.md },
    badge: { borderRadius: radius.sm },
  });
}
