import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    root: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm },
    key: { flex: 2 },
    value: { flex: 3 },
  });
}
