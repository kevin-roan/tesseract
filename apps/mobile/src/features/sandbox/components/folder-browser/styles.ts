import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    badges: { flexDirection: "row", gap: spacing.xs },
    error: { gap: spacing.md },
  });
}
