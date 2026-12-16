import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    form: { gap: spacing.md },
    actions: { flexDirection: "row", gap: spacing.sm },
  });
}
