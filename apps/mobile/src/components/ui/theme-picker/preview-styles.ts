import { StyleSheet } from "react-native";
import { alpha, themeLayers, type ThemePalette } from "@tesseract/protocol/themes";

import { DotSize, Radius, Spacing } from "@/theme";

const PREVIEW_HEIGHT = 84;
const LINE_HEIGHT = 4;

export const previewHues = (theme: ThemePalette): readonly string[] => [theme.red, theme.yellow, theme.green, theme.cyan, theme.blue, theme.purple];

export function createPreviewStyles(theme: ThemePalette) {
  const layers = themeLayers(theme);
  const border = alpha(theme.text, 0.1);
  const line = { height: LINE_HEIGHT, borderRadius: LINE_HEIGHT / 2 };
  return StyleSheet.create({
    preview: {
      flexDirection: "row",
      height: PREVIEW_HEIGHT,
      overflow: "hidden",
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: border,
      borderRadius: Radius.md,
      backgroundColor: layers.background,
    },
    sidebar: { width: "30%", gap: Spacing.xs, paddingVertical: Spacing.md, paddingHorizontal: Spacing.sm, backgroundColor: layers.sunken },
    sideLine: { ...line, backgroundColor: theme.textTertiary, opacity: 0.55 },
    sideLineActive: { backgroundColor: theme.accent, opacity: 1 },
    main: { flex: 1, gap: Spacing.xs, padding: Spacing.sm },
    titleLine: { ...line, width: "62%", backgroundColor: theme.text },
    bodyLine: { ...line, width: "86%", backgroundColor: theme.textSecondary, opacity: 0.7 },
    bodyLineShort: { width: "48%" },
    panel: {
      flexDirection: "row",
      alignItems: "center",
      gap: Spacing.xs,
      padding: Spacing.xs,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: border,
      borderRadius: Radius.xs,
      backgroundColor: layers.surface,
    },
    pill: { ...line, width: Spacing.base, backgroundColor: theme.accent },
    hues: { flexDirection: "row", gap: Spacing.xs, marginTop: "auto" },
    hue: { width: DotSize.md, height: DotSize.md, borderRadius: Radius.full },
  });
}
