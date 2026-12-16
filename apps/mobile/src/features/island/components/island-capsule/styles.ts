import { StyleSheet } from "react-native";

import { BorderWidth, Shadows, type Theme } from "@/theme";

import { ISLAND_CAPSULE_HEIGHT, ISLAND_CAPSULE_WIDTH } from "../../utils/constants";

export default function createStyles({ colors, spacing }: Theme) {
  return StyleSheet.create({
    capsule: {
      position: "absolute",
      top: 0,
      left: 0,
      width: ISLAND_CAPSULE_WIDTH,
      height: ISLAND_CAPSULE_HEIGHT,
      borderRadius: ISLAND_CAPSULE_HEIGHT / 2,
      borderCurve: "continuous",
      borderWidth: BorderWidth.hairline,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surfaceSunken,
      ...Shadows.level2,
    },
    fill: { flex: 1 },
    press: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, paddingHorizontal: spacing.md },
    value: { textAlign: "center" },
  });
}
