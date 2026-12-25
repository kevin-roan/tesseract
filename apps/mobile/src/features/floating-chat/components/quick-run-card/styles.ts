import { StyleSheet } from "react-native";

import { BorderWidth, type Theme } from "@/theme";

export default function createStyles({ colors, radius, spacing }: Theme) {
  return StyleSheet.create({
    card: { flexDirection: "row", borderRadius: radius.lg, backgroundColor: colors.backgroundElement },
    needsMe: { borderWidth: BorderWidth.thin, borderColor: colors.success },
    body: { flex: 1, gap: spacing.xs, paddingVertical: spacing.md, paddingLeft: spacing.md },
    line: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    shrink: { flexShrink: 1 },
    title: { alignSelf: "flex-start" },
    spacer: { flex: 1 },
    actions: { justifyContent: "space-between", padding: spacing.xs },
  });
}
