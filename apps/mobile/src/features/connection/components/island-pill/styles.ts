import { StyleSheet } from "react-native";

import { BorderWidth, type Theme } from "@/theme";

import { ISLAND_SURFACE, ISLAND_TEXT } from "../../utils/constants";

export default function createStyles({ spacing, text }: Theme) {
  return StyleSheet.create({
    layer: { position: "absolute", left: 0, right: 0, alignItems: "center" },
    pill: {
      overflow: "visible",
      backgroundColor: ISLAND_SURFACE,
      borderWidth: BorderWidth.thick,
      shadowOffset: { width: 0, height: 0 },
      shadowRadius: 12,
    },
    content: { ...StyleSheet.absoluteFill },
    phase: { ...StyleSheet.absoluteFill, flexDirection: "row", justifyContent: "space-between" },
    leading: { alignItems: "center", justifyContent: "center", paddingLeft: spacing.xs },
    trailing: { alignItems: "center", justifyContent: "center", paddingRight: spacing.xs },
    label: { ...text.label, color: ISLAND_TEXT },
  });
}
