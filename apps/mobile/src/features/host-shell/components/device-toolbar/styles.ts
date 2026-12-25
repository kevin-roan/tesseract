import { StyleSheet } from "react-native";
import type { EdgeInsets } from "react-native-safe-area-context";

import type { Theme } from "@/theme";

export default function createStyles({ colors, spacing }: Theme, safeArea: EdgeInsets, raised: boolean) {
  return StyleSheet.create({
    bar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-around",
      paddingTop: spacing.xs,
      paddingBottom: (raised ? 0 : safeArea.bottom) + spacing.xs,
      paddingLeft: safeArea.left + spacing.md,
      paddingRight: safeArea.right + spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      backgroundColor: colors.background,
    },
  });
}
