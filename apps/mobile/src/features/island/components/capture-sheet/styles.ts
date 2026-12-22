import { StyleSheet } from "react-native";

import { BorderWidth, type Theme } from "@/theme";

import { CAPTURE_CARD_MAX_WIDTH } from "../../utils/constants";

export default function createStyles({ colors, spacing, radius }: Theme) {
  return StyleSheet.create({
    root: { flex: 1, alignItems: "center", justifyContent: "flex-end", paddingHorizontal: spacing.sm },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.overlay },
    card: {
      width: "100%",
      maxWidth: CAPTURE_CARD_MAX_WIDTH,
      borderRadius: radius.sheet,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
      backgroundColor: colors.surfaceElevated,
    },
    expanded: { flex: 1 },
    content: { gap: spacing.base, padding: spacing.base },
  });
}
