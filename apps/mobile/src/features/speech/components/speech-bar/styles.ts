import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ colors, spacing, gutter, maxContentWidth }: Theme) {
  return StyleSheet.create({
    bar: {
      gap: spacing.xs,
      width: "100%",
      maxWidth: maxContentWidth,
      alignSelf: "center",
      paddingHorizontal: gutter,
      paddingVertical: spacing.xs,
      backgroundColor: colors.background,
    },
    line: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
    sentence: { flex: 1 },
    spacer: { flex: 1 },
  });
}
