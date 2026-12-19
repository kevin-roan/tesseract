import { StyleSheet } from "react-native";

import { BorderWidth, type Theme } from "@/theme";

import { ISLAND_SURFACE, ISLAND_TEXT } from "../../utils/constants";

export default function createStyles({ spacing, radius, text, gutter }: Theme) {
  return StyleSheet.create({
    layer: { position: "absolute", left: gutter, right: gutter, alignItems: "center" },
    pill: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.sm,
      borderRadius: radius.full,
      borderWidth: BorderWidth.thick,
      backgroundColor: ISLAND_SURFACE,
      shadowOffset: { width: 0, height: 0 },
      shadowRadius: 10,
      elevation: 8,
    },
    phase: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    divider: { width: BorderWidth.thin, alignSelf: "stretch", backgroundColor: ISLAND_TEXT, opacity: 0.25 },
    label: { ...text.label, color: ISLAND_TEXT, flexShrink: 1 },
  });
}
