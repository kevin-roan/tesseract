import { StyleSheet } from "react-native";

import { BorderWidth, type Theme } from "@/theme";

export default function createStyles({ colors, spacing, radius }: Theme) {
  return StyleSheet.create({
    viewport: {
      width: "100%",
      aspectRatio: 1,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
      borderRadius: radius.lg,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    camera: { ...StyleSheet.absoluteFill },
    prompt: { alignItems: "center", gap: spacing.md, padding: spacing.xl },
    center: { textAlign: "center" },
  });
}
