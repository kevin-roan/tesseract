import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    line: { flexDirection: "row", alignItems: "center", paddingRight: spacing.sm },
    row: { flex: 1 },
  });
}
