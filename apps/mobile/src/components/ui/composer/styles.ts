import { StyleSheet } from "react-native";

import { BorderWidth, MinTouchTarget, ShellSize, type Theme } from "@/theme";

export default function createStyles({ colors, spacing, radius, text }: Theme) {
  return StyleSheet.create({
    shell: {
      backgroundColor: colors.surfaceElevated,
      borderRadius: radius.xl,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
      overflow: "hidden",
    },
    focused: { borderColor: colors.borderStrong },
    input: {
      ...text.body,
      lineHeight: undefined,
      color: colors.text,
      minHeight: MinTouchTarget,
      maxHeight: ShellSize.composerMaxHeight,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
      paddingBottom: spacing.xs,
      textAlignVertical: "top",
    },
    bar: { flexDirection: "row", alignItems: "center", paddingLeft: spacing.xs },
    tools: { flex: 1 },
    toolsContent: { alignItems: "center", gap: spacing.xs + spacing.xxs, paddingRight: spacing.sm },
  });
}
