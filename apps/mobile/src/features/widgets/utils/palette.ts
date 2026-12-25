import { mix, themeById, type ThemeId } from "@tesseract/protocol/themes";

import type { WidgetPalette, WidgetSnapshot } from "@/modules/tesseract-island";

import type { AppearanceSettings } from "@/features/settings/utils/appearance";
import { colorsFor } from "@/theme/colors/semantic";

const BORDER_STRENGTH = 0.12;
/** Dark themes have pastel hues, light themes deep ones. */
const DARK_INK = "#14161A";
const LIGHT_INK = "#FFFFFF";

export function widgetPalette(scheme: ThemeId): WidgetPalette {
  const colors = colorsFor(scheme);
  const theme = themeById(scheme);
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
    red: theme.red,
    orange: theme.orange,
    yellow: theme.yellow,
    green: theme.green,
    cyan: theme.cyan,
    blue: theme.blue,
    purple: theme.purple,
    onVivid: theme.mode === "dark" ? DARK_INK : LIGHT_INK,
  };
}

/** The widgets follow the device's light and dark mode only when the app does. */
export function widgetPalettes({ appearance, darkTheme, lightTheme }: AppearanceSettings): WidgetSnapshot["palettes"] {
  const light = widgetPalette(appearance === "dark" ? darkTheme : lightTheme);
  const dark = widgetPalette(appearance === "light" ? lightTheme : darkTheme);
  return { light, dark };
}
