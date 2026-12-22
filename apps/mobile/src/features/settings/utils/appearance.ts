import { DEFAULT_THEME, themeById, type ThemeChoice, type ThemeId } from "@tesseract/protocol/themes";

import type { SystemScheme } from "@/theme";

import type { AppearancePreference } from "../types";
import { APPEARANCE_PREFERENCES } from "./constants";

export const isAppearancePreference = (value: unknown): value is AppearancePreference =>
  (APPEARANCE_PREFERENCES as readonly unknown[]).includes(value);

/** The light/dark mode the app is drawn in, given the preference and the device's own setting. */
export function resolveMode(preference: AppearancePreference, system: string | null | undefined): SystemScheme {
  if (preference !== "system") return preference;
  return system === "light" ? "light" : "dark";
}

export const DEFAULT_THEME_CHOICE: ThemeChoice = { darkTheme: DEFAULT_THEME.dark, lightTheme: DEFAULT_THEME.light };

export type AppearanceSettings = ThemeChoice & { appearance: AppearancePreference };

/** Picking a theme of the mode that isn't shown switches to that mode, so the choice is visible right away. */
export function themePatch(id: ThemeId, appearance: AppearancePreference): Partial<AppearanceSettings> {
  const { mode } = themeById(id);
  const patch = mode === "dark" ? { darkTheme: id } : { lightTheme: id };
  return appearance === "system" || appearance === mode ? patch : { ...patch, appearance: mode };
}

/** What `Appearance.setColorScheme` gets, so native chrome (alerts, pickers, keyboards) matches. */
export function nativeScheme(preference: AppearancePreference): SystemScheme | "unspecified" {
  return preference === "system" ? "unspecified" : preference;
}
