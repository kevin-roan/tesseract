import type { Appearance } from "../../../../shared/runtime";
import type { RadioChoice } from "../../../components/RadioRows";

export const SECTION_LABELS = {
  title: "Appearance",
  modeGroup: "Mode",
  modeDescription: "Choose when Tesseract uses its light or dark theme.",
  interfaceFontGroup: "Interface font",
  interfaceFontDescription: "Used for menus, buttons and text.",
  interfaceFontSample: "Review the changes before you merge",
  codeFontGroup: "Coding font",
  codeFontDescription: "Used in code, diffs, logs and terminals.",
  codeFontSample: 'id => "0O 1lI"',
  darkGroup: "Dark theme",
  darkDescription: "Used in dark mode, or when your desktop is dark.",
  lightGroup: "Light theme",
  lightDescription: "Used in light mode, or when your desktop is light.",
} as const;

export const APPEARANCE_CHOICES: readonly RadioChoice<Appearance>[] = [
  { id: "system", title: "System", subtitle: "Follow the light or dark setting of your desktop" },
  { id: "light", title: "Light", subtitle: "Always use the light theme" },
  { id: "dark", title: "Dark", subtitle: "Always use the dark theme" },
];
