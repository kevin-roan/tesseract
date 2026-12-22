import { StyleSheet } from "react-native";

import { BorderWidth, type Theme } from "@/theme";

const PHONE_COLUMNS = 2;
const TABLET_COLUMNS = 3;

export default function createStyles({ colors, spacing, radius, isTablet }: Theme) {
  const inset = spacing.md / 2;
  return StyleSheet.create({
    grid: { flexDirection: "row", flexWrap: "wrap", margin: -inset },
    cell: { width: `${100 / (isTablet ? TABLET_COLUMNS : PHONE_COLUMNS)}%`, padding: inset },
    card: {
      gap: spacing.sm,
      padding: spacing.sm,
      borderWidth: BorderWidth.thick,
      borderColor: "transparent",
      borderRadius: radius.card,
      backgroundColor: colors.surface,
    },
    selected: { borderColor: colors.accent },
    footer: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.xs },
    name: { flexShrink: 1 },
  });
}
