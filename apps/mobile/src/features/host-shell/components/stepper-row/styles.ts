import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    root: { flexDirection: "row", alignItems: "center", paddingRight: spacing.xs },
    row: { flex: 1, minWidth: 0 },
    value: { minWidth: spacing["2xl"], textAlign: "center" },
  });
}
