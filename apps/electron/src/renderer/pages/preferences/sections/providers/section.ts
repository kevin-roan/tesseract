import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { PROVIDERS_LABELS } from "../../providers/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "providers",
  title: PROVIDERS_LABELS.title,
  icon: "views",
  group: "general",
  order: 15,
  keywords: SECTION_KEYWORDS.providers,
  component: lazy(() => import("../../providers/ProvidersPreferences")),
});
