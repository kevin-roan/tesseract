import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing, gutter, maxContentWidth }: Theme) {
  return StyleSheet.create({
    body: { flex: 1 },
    tabs: { paddingHorizontal: gutter, paddingVertical: spacing.sm },
    list: {
      gap: spacing.base,
      width: "100%",
      maxWidth: maxContentWidth,
      alignSelf: "center",
      paddingHorizontal: gutter,
      paddingTop: spacing.sm,
      paddingBottom: spacing.base,
    },
    footer: { gap: spacing.md },
    brief: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    briefText: { flexShrink: 1 },
    jump: { position: "absolute", right: spacing.md, bottom: spacing.sm },
  });
}
