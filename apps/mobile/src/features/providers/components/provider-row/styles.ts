import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    line: { flexDirection: "row", alignItems: "center", paddingRight: spacing.base },
    row: { flex: 1 },
    leading: { alignItems: "center", gap: spacing.xs },
    accent: { width: spacing.base, height: spacing.xxs, borderRadius: spacing.xxs },
  });
}
