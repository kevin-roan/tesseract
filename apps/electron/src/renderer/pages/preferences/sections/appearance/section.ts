import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { SECTION_LABELS } from "../../appearance/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "appearance",
  title: SECTION_LABELS.title,
  icon: "appearance",
  group: "general",
  order: 0,
  keywords: SECTION_KEYWORDS.appearance,
  component: lazy(() => import("../../appearance/AppearancePreferences")),
});
