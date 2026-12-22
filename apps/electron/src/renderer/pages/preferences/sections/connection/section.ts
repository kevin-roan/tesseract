import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { SECTION_LABELS } from "../../connection/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "connection",
  title: SECTION_LABELS.title,
  icon: "connection",
  group: "connections",
  order: 100,
  keywords: SECTION_KEYWORDS.connection,
  component: lazy(() => import("../../connection/ConnectionPreferences")),
});
