import { StyleSheet } from "react-native";

import { ControlHeight, type Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    tool: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, minHeight: ControlHeight.sm, paddingVertical: spacing.xs },
    icon: { paddingTop: spacing.xs },
    summary: { flex: 1 },
  });
}
