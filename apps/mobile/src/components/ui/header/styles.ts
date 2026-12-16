import { StyleSheet } from "react-native";

import { ShellSize, type Theme } from "@/theme";

export default function createStyles({ colors, spacing }: Theme) {
  return StyleSheet.create({
    header: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: ShellSize.header,
      paddingLeft: spacing.xs,
      paddingRight: spacing.xs,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider,
    },
    rooted: { paddingLeft: spacing.base },
    titles: { flex: 1, justifyContent: "center" },
    subtitle: { flexDirection: "row", alignItems: "center", gap: spacing.xs + spacing.xxs },
    subtitleText: { flexShrink: 1 },
    actions: { flexDirection: "row", alignItems: "center" },
  });
}
