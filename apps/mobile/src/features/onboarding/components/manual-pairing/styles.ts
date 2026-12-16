import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    section: { gap: spacing.lg },
    heading: { gap: spacing.xs },
    actions: { gap: spacing.sm },
  });
}
