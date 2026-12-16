import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    head: { gap: spacing.xs },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  });
}
