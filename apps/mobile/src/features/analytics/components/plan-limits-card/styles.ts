import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles(theme: Theme) {
  return StyleSheet.create({
    card: { gap: theme.spacing.lg, padding: theme.spacing.lg },
    account: { gap: theme.spacing.md },
    row: { gap: theme.spacing.xs },
    line: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: theme.spacing.md },
    track: {
      height: theme.spacing.sm,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.backgroundSelected,
      overflow: "hidden",
    },
    fill: { height: "100%", borderRadius: theme.radius.pill },
  });
}
