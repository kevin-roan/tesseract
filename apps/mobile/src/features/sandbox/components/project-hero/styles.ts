import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    titleRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
    title: { flex: 1 },
  });
}
