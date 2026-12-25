import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    line: { flexDirection: "row", alignItems: "center", gap: spacing.xs, alignSelf: "flex-start", maxWidth: "100%" },
    text: { flexShrink: 1 },
  });
}
