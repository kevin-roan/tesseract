import { useCallback } from "react";
import type { AppSettings } from "../../../../shared/contracts/app";
import { CODE_FONTS, INTERFACE_FONTS, type CodeFontId, type InterfaceFontId } from "../../../../shared/fonts";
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
  const current: Pick<AppSettings, "appearance" | "interfaceFont" | "codeFont" | "darkTheme" | "lightTheme"> = {
    appearance: pending?.appearance ?? settings.appearance,
    interfaceFont: pending?.interfaceFont ?? settings.interfaceFont,
    codeFont: pending?.codeFont ?? settings.codeFont,
    darkTheme: pending?.darkTheme ?? settings.darkTheme,
    lightTheme: pending?.lightTheme ?? settings.lightTheme,
  };
  const { mutate } = update;
  const selectAppearance = useCallback((appearance: Appearance) => mutate({ appearance }), [mutate]);
  const selectInterfaceFont = useCallback((interfaceFont: InterfaceFontId) => mutate({ interfaceFont }), [mutate]);
  const selectCodeFont = useCallback((codeFont: CodeFontId) => mutate({ codeFont }), [mutate]);
  const selectTheme = useCallback((id: ThemeId) => mutate(themePatch(id, current.appearance)), [mutate, current.appearance]);
  return {
    ...current,
    interfaceFonts: INTERFACE_FONTS,
    codeFonts: CODE_FONTS,
    darkThemes: DARK_THEMES,
    lightThemes: LIGHT_THEMES,
    selectAppearance,
    selectInterfaceFont,
    selectCodeFont,
    selectTheme,
  };
}
