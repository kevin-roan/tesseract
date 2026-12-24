import { mix, type ThemeId } from "@tesseract/protocol/themes";

import type { WidgetPalette, WidgetSnapshot } from "@/modules/tesseract-island";

import type { AppearanceSettings } from "@/features/settings/utils/appearance";
import { colorsFor } from "@/theme/colors/semantic";

const BORDER_STRENGTH = 0.12;

export function widgetPalette(scheme: ThemeId): WidgetPalette {
  const colors = colorsFor(scheme);
  return {
    background: colors.background,
    surface: colors.surface,
    border: mix(colors.background, colors.text, BORDER_STRENGTH),
    track: colors.backgroundSelected,
    text: colors.text,
    secondary: colors.textSecondary,
    tertiary: colors.textTertiary,
    accent: colors.accent,
    onAccent: colors.accentInk,
    success: colors.success,
    warning: colors.warning,
    danger: colors.danger,
    info: colors.info,
  };
}

/** The widgets follow the device's light and dark mode only when the app does. */
export function widgetPalettes({ appearance, darkTheme, lightTheme }: AppearanceSettings): WidgetSnapshot["palettes"] {
  const light = widgetPalette(appearance === "dark" ? darkTheme : lightTheme);
  const dark = widgetPalette(appearance === "light" ? lightTheme : darkTheme);
  return { light, dark };
}
