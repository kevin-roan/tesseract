import { StyleSheet } from "react-native";

import { DotSize, type Theme } from "@/theme";

export default function createStyles({ colors, radius }: Theme) {
  return StyleSheet.create({
    dot: {
      width: DotSize.md,
      height: DotSize.md,
      borderRadius: radius.full,
      backgroundColor: colors.dangerSolid,
    },
  });
}
