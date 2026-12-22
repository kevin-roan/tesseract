import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ colors, radius }: Theme) {
  return StyleSheet.create({
    bar: { color: "transparent", backgroundColor: colors.backgroundSelected, borderRadius: radius.xs, overflow: "hidden" },
  });
}
