import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles(theme: Theme) {
  return StyleSheet.create({
    body: {
      gap: theme.spacing.md,
    },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: theme.spacing.sm,
    },
    path: {
      ...theme.text.code,
      color: theme.colors.textSecondary,
    },
  });
}
