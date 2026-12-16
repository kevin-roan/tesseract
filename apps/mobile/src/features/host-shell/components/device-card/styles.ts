import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    body: { gap: spacing.sm, paddingHorizontal: spacing.base, paddingBottom: spacing.base },
    actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
  });
}
