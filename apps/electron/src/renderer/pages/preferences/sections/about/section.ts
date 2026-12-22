import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { ABOUT_LABELS } from "../../about/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "about",
  title: ABOUT_LABELS.title,
  icon: "info",
  group: "general",
  order: 40,
  keywords: SECTION_KEYWORDS.about,
  component: lazy(() => import("../../about/AboutPreferences")),
});
