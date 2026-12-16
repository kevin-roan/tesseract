import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing, radius }: Theme) {
  return StyleSheet.create({
    frame: { marginHorizontal: spacing.sm, marginVertical: spacing.xxs, borderRadius: radius.md, overflow: "hidden" },
  });
}
