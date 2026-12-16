import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    row: { flexDirection: "row", gap: spacing.md, paddingHorizontal: spacing.base, paddingVertical: spacing.md },
    label: { flexShrink: 0 },
    value: { flex: 1, textAlign: "right" },
  });
}
