import { useLayoutEffect } from "react";
import { Appearance } from "react-native";
import { useShallow } from "zustand/react/shallow";
import { activeThemeId } from "@tesseract/protocol/themes";

import { useColorScheme } from "@/hooks/use-color-scheme";
import type { ColorSchemeName } from "@/theme";

import { useSettingsStore } from "../store/settings-store";
import { nativeScheme, resolveMode } from "../utils/appearance";

/** The app's theme from the appearance settings, kept in step with the native color scheme. */
export function useAppScheme(): ColorSchemeName {
  const preference = useSettingsStore((state) => state.appearance);
  const choice = useSettingsStore(useShallow(({ darkTheme, lightTheme }) => ({ darkTheme, lightTheme })));
  const system = useColorScheme();

  useLayoutEffect(() => {
    Appearance.setColorScheme(nativeScheme(preference));
  }, [preference]);

  return activeThemeId(choice, resolveMode(preference, system) === "dark");
}
