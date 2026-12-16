import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    summary: { gap: spacing.sm, padding: spacing.base },
    header: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
    icon: { paddingTop: spacing.xxs },
    body: { flex: 1, minWidth: 0, gap: spacing.xxs },
    footer: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.base, paddingBottom: spacing.base },
  });
}
