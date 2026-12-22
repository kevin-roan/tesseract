import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing, gutter }: Theme) {
  return StyleSheet.create({
    tabs: { paddingHorizontal: gutter, paddingVertical: spacing.sm },
  });
}
