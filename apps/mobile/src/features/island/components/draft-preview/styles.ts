import { StyleSheet } from "react-native";

import { AvatarSize, BorderWidth, type Theme } from "@/theme";

export default function createStyles({ colors, spacing, radius }: Theme) {
  return StyleSheet.create({
    thumbs: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    thumb: {
      width: AvatarSize.xl,
      height: AvatarSize.xl,
      borderRadius: radius.md,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
      backgroundColor: colors.backgroundElement,
    },
  });
}
