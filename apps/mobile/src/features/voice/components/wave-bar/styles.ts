import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

import { LIVE_WAVE } from "../../utils/constants";

export default function createStyles({ colors, radius }: Theme) {
  return StyleSheet.create({
    column: {
      flex: 1,
      alignSelf: "stretch",
      alignItems: "center",
      justifyContent: "center",
    },
    bar: {
      width: "100%",
      maxWidth: LIVE_WAVE.maxBarWidth,
      borderRadius: radius.full,
      backgroundColor: colors.textTertiary,
    },
    live: {
      backgroundColor: colors.accent,
      experimental_backgroundImage: `linear-gradient(180deg, ${colors.accentStrong}, ${colors.accent})`,
    },
  });
}
