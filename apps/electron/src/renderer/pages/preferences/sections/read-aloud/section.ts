import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { SECTION_KEYWORDS } from "../../labels";
import { READ_ALOUD_LABELS } from "../../read-aloud/labels";

export default definePreferencesSection({
  id: "read-aloud",
  title: READ_ALOUD_LABELS.title,
  icon: "volumeUp",
  group: "general",
  order: 35,
  keywords: SECTION_KEYWORDS["read-aloud"],
  component: lazy(() => import("../../read-aloud/ReadAloudPreferences")),
});
