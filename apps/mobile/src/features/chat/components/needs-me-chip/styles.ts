import { StyleSheet } from "react-native";

import { BorderWidth, ControlHeight, type Theme } from "@/theme";

export default function createStyles({ colors, spacing, radius }: Theme) {
  return StyleSheet.create({
    chip: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: spacing.xs + spacing.xxs,
      minHeight: ControlHeight.sm,
      marginHorizontal: spacing.sm,
      marginTop: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      borderWidth: BorderWidth.thin,
      borderColor: colors.success,
      backgroundColor: colors.successMuted,
    },
    active: { backgroundColor: colors.success },
  });
}
