import { StyleSheet } from "react-native";

import { BorderWidth, ControlHeight, MinTouchTarget, Opacity, type Theme, type ThemeColor } from "@/theme";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const inks: Record<ButtonVariant, ThemeColor> = { primary: "textInverse", secondary: "text", ghost: "textSecondary", danger: "textOnNotification" };

export const buttonInk = (variant: ButtonVariant): ThemeColor => inks[variant];

export default function createStyles({ colors, spacing, radius }: Theme) {
  const fills: Record<ButtonVariant, string> = {
    primary: colors.text,
    secondary: colors.surface,
    ghost: "transparent",
    danger: colors.dangerSolid,
  };
  const heights: Record<ButtonSize, number> = { sm: ControlHeight.sm, md: ControlHeight.md, lg: MinTouchTarget };

  return {
    ...StyleSheet.create({
      base: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        borderRadius: radius.pill,
        borderWidth: BorderWidth.thin,
        borderColor: "transparent",
      },
      stretch: { alignSelf: "stretch" },
      hug: { alignSelf: "flex-start" },
      disabled: { opacity: Opacity.disabled },
      outlined: { borderColor: colors.borderStrong },
      label: { flexShrink: 1 },
    }),
    fill: (variant: ButtonVariant) => ({ backgroundColor: fills[variant] }),
    size: (size: ButtonSize) => ({ minHeight: heights[size], paddingHorizontal: size === "sm" ? spacing.md : spacing.base }),
    hitSlop: (size: ButtonSize) => Math.max(0, (MinTouchTarget - heights[size]) / 2),
  };
}
