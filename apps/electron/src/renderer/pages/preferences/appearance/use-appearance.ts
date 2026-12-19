import { useCallback } from "react";
import type { AppSettings } from "../../../../shared/contracts/app";
import type { Appearance } from "../../../../shared/runtime";
import { themesFor, type ThemeId } from "../../../../shared/themes";
import { themePatch } from "../../../app/scheme";
import { useSettings, useUpdateSettings } from "../../../app/settings";

const DARK_THEMES = themesFor("dark");
const LIGHT_THEMES = themesFor("light");

export function useAppearance() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const pending = update.isPending ? update.variables : undefined;
  const current: Pick<AppSettings, "appearance" | "darkTheme" | "lightTheme"> = {
    appearance: pending?.appearance ?? settings.appearance,
    darkTheme: pending?.darkTheme ?? settings.darkTheme,
    lightTheme: pending?.lightTheme ?? settings.lightTheme,
  };
  const { mutate } = update;
  const selectAppearance = useCallback((appearance: Appearance) => mutate({ appearance }), [mutate]);
  const selectTheme = useCallback((id: ThemeId) => mutate(themePatch(id, current.appearance)), [mutate, current.appearance]);
  return { ...current, darkThemes: DARK_THEMES, lightThemes: LIGHT_THEMES, selectAppearance, selectTheme };
}
