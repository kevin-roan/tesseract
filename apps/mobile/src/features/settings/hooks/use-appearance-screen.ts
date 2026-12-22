import { themesFor } from "@tesseract/protocol/themes";
import { useShallow } from "zustand/react/shallow";

import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";

import { useSettingsStore } from "../store/settings-store";
import { APPEARANCE_SEGMENTS, SETTINGS_COPY } from "../utils/constants";

const DARK_THEMES = themesFor("dark");
const LIGHT_THEMES = themesFor("light");

export function useAppearanceScreen() {
  const nav = useSandboxNavigation();
  const settings = useSettingsStore(
    useShallow(({ appearance, darkTheme, lightTheme, setAppearance, setTheme }) => ({ appearance, darkTheme, lightTheme, setAppearance, setTheme })),
  );

  return {
    back: nav.back,
    mode: { segments: APPEARANCE_SEGMENTS, value: settings.appearance, onChange: settings.setAppearance },
    groups: [
      { id: "dark", title: SETTINGS_COPY.darkThemeTitle, footnote: SETTINGS_COPY.darkThemeFootnote, themes: DARK_THEMES, value: settings.darkTheme },
      { id: "light", title: SETTINGS_COPY.lightThemeTitle, footnote: SETTINGS_COPY.lightThemeFootnote, themes: LIGHT_THEMES, value: settings.lightTheme },
    ],
    selectTheme: settings.setTheme,
  };
}
