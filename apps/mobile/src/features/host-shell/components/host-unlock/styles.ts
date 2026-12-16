import { StyleSheet } from "react-native";

import { ControlHeight, type Theme } from "@/theme";

export default function createStyles({ spacing, gutter }: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, gap: spacing.base, paddingHorizontal: gutter, paddingVertical: spacing.lg },
    center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.lg },
    heading: { alignItems: "center", gap: spacing.xs },
    status: { alignItems: "center", gap: spacing.xs, minHeight: ControlHeight.sm },
    line: { textAlign: "center" },
  });
}
