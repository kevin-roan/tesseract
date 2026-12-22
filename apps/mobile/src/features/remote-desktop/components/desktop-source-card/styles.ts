import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ colors, spacing }: Theme) {
  return StyleSheet.create({
    frame: { flexGrow: 1, flexBasis: "46%", maxWidth: "100%" },
    card: { flexGrow: 1 },
    float: { position: "absolute", top: spacing.sm, right: spacing.sm },
    preview: { aspectRatio: 16 / 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.backgroundElement },
    body: { gap: spacing.xxs, padding: spacing.md },
  });
}
