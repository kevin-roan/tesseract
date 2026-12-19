import { useState } from "react";
import { DEFAULT_THEME, themesFor, type ThemeId } from "../../../shared/themes";
import { defineGalleryEntry } from "../../app/define";
import { ThemePicker } from "./ThemePicker";

function ThemePickerGallery() {
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME.dark);
  return <ThemePicker themes={themesFor("dark")} value={theme} onSelect={setTheme} label="Dark theme" />;
}

export default defineGalleryEntry({
  id: "theme-picker",
  title: "ThemePicker",
  group: "Form controls",
  render: () => <ThemePickerGallery />,
});
