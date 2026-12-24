import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    form: { gap: spacing.base },
    actions: { flexDirection: "row" },
  });
}
