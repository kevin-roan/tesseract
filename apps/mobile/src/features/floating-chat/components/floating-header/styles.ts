import { StyleSheet } from "react-native";

import { ControlHeight, MinTouchTarget, type Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    header: { flexDirection: "row", alignItems: "center", minHeight: MinTouchTarget, paddingHorizontal: spacing.sm, gap: spacing.xs },
    mark: { width: ControlHeight.sm, height: ControlHeight.sm, alignItems: "center", justifyContent: "center" },
    titles: { flex: 1, alignItems: "flex-start" },
    title: { flexShrink: 1 },
    subtitle: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  });
}
