import { StyleSheet } from "react-native";

import { ShellSize, type Theme } from "@/theme";

export default function createStyles({ colors, spacing }: Theme) {
  return StyleSheet.create({
    bar: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: ShellSize.tabBar,
      paddingHorizontal: spacing.xs,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      backgroundColor: colors.background,
    },
    titles: { flex: 1, minWidth: spacing["6xl"] },
    status: { flexDirection: "row", alignItems: "center", gap: spacing.xs + spacing.xxs },
    statusText: { flexShrink: 1 },
    actions: { flexGrow: 0, flexShrink: 1 },
    actionsContent: { alignItems: "center" },
  });
}
