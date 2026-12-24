import { StyleSheet } from "react-native";

import { MinTouchTarget, ShellSize, type Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    header: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: ShellSize.header,
      paddingLeft: spacing.xs,
      paddingRight: spacing.sm,
    },
    compact: { minHeight: MinTouchTarget },
    rooted: { minHeight: MinTouchTarget, paddingLeft: spacing.lg },
    titles: { flex: 1, justifyContent: "center" },
    subtitle: { flexDirection: "row", alignItems: "center", gap: spacing.xs + spacing.xxs },
    subtitleText: { flexShrink: 1 },
    actions: { flexDirection: "row", alignItems: "center" },
  });
}
