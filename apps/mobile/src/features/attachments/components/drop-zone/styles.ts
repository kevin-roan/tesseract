import { StyleSheet } from "react-native";

import { BorderWidth, ZIndex, type Theme } from "@/theme";

export default function createStyles({ colors, radius, spacing }: Theme) {
  return StyleSheet.create({
    highlight: {
      ...StyleSheet.absoluteFill,
      zIndex: ZIndex.raised,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.sm,
      borderRadius: radius["3xl"],
      borderWidth: BorderWidth.thick,
      borderColor: colors.accentStrong,
      backgroundColor: colors.accentMuted,
    },
  });
}
