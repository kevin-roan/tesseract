import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing, gutter }: Theme) {
  return StyleSheet.create({
    levels: { paddingHorizontal: gutter, paddingTop: spacing.sm },
    note: { paddingHorizontal: gutter, paddingVertical: spacing.sm },
    actions: { flexDirection: "row", gap: spacing.sm },
    action: { flex: 1 },
  });
}
