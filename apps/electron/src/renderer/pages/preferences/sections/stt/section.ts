import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { SECTION_LABELS } from "../../stt/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "stt",
  title: SECTION_LABELS.title,
  icon: "microphone",
  group: "general",
  order: 30,
  keywords: SECTION_KEYWORDS.stt,
  component: lazy(() => import("../../stt/SttPreferences")),
});
