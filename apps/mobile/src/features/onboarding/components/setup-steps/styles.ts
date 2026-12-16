import { StyleSheet } from "react-native";

import { AvatarSize, BorderWidth, type Theme } from "@/theme";

export default function createStyles({ colors, spacing, radius }: Theme) {
  return StyleSheet.create({
    steps: { gap: spacing.lg },
    step: { flexDirection: "row", gap: spacing.md },
    index: {
      width: AvatarSize.sm,
      height: AvatarSize.sm,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.full,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
    },
    body: { flex: 1, gap: spacing.xs },
    command: { paddingTop: spacing.xs },
  });
}
