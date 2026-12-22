import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  });
}
