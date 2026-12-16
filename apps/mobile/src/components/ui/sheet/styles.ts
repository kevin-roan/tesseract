import { StyleSheet } from "react-native";

import { BorderWidth, ShellSize, type Theme } from "@/theme";

export default function createStyles({ colors, spacing, radius, height, gutter }: Theme) {
  return StyleSheet.create({
    root: { flex: 1, justifyContent: "flex-end" },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.overlay },
    sheet: {
      flexShrink: 1,
      maxHeight: height * ShellSize.sheetMaxHeightRatio,
      backgroundColor: colors.surfaceElevated,
      borderTopLeftRadius: radius.sheet,
      borderTopRightRadius: radius.sheet,
      borderWidth: BorderWidth.thin,
      borderBottomWidth: 0,
      borderColor: colors.border,
    },
    grip: { paddingTop: spacing.sm, paddingBottom: spacing.xs, alignItems: "center" },
    handle: { width: ShellSize.handleWidth, height: ShellSize.handleHeight, borderRadius: radius.full, backgroundColor: colors.borderStrong },
    header: { flexDirection: "row", alignItems: "center", paddingLeft: gutter, paddingRight: spacing.xs },
    title: { flex: 1 },
    scroll: { flexShrink: 1 },
    content: { paddingHorizontal: gutter, paddingBottom: spacing.base, gap: spacing.base },
    flush: { paddingBottom: spacing.lg },
    footer: {
      paddingHorizontal: gutter,
      paddingVertical: spacing.md,
      gap: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.divider,
    },
  });
}
