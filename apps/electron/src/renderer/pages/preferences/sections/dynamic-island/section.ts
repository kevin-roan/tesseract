import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { DYNAMIC_ISLAND_LABELS } from "../../dynamic-island/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "dynamic-island",
  title: DYNAMIC_ISLAND_LABELS.title,
  icon: "activity",
  group: "devices",
  order: 210,
  keywords: SECTION_KEYWORDS["dynamic-island"],
  component: lazy(() => import("../../dynamic-island/DynamicIslandPreferences")),
});
