import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { KEYBINDINGS_LABELS } from "../../keybindings/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "keybindings",
  title: KEYBINDINGS_LABELS.title,
  icon: "keyboard",
  group: "general",
  order: 10,
  keywords: SECTION_KEYWORDS.keybindings,
  component: lazy(() => import("../../keybindings/KeybindingsPreferences")),
});
