import { StyleSheet } from "react-native";

import { ControlHeight, type Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingLeft: spacing.md, paddingRight: spacing.xs },
    body: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: ControlHeight.md },
    title: { flex: 1 },
  });
}
