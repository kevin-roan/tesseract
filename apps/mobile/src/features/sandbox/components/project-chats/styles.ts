import { StyleSheet } from "react-native";

import { BorderWidth, type Theme } from "@/theme";

export default function createStyles({ colors, spacing }: Theme) {
  return StyleSheet.create({
    list: { gap: spacing.sm },
    card: { gap: spacing.sm, paddingHorizontal: spacing.base, paddingVertical: spacing.md },
    running: { borderWidth: BorderWidth.thin, borderColor: colors.infoMuted },
    needsMe: { borderWidth: BorderWidth.thin, borderColor: colors.success, backgroundColor: colors.successMuted },
    head: { flexDirection: "row", alignItems: "center", gap: spacing.md },
    body: { flex: 1, gap: spacing.xxs },
    status: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  });
}
