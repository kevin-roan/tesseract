import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    heading: { gap: spacing.xs, paddingTop: spacing.xl },
    footer: { gap: spacing.sm },
    hint: { textAlign: "center" },
  });
}
