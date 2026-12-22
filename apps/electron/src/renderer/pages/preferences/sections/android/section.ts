import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { ANDROID_SETTINGS_LABELS } from "../../android/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "android",
  title: ANDROID_SETTINGS_LABELS.title,
  icon: "smartphone",
  group: "devices",
  order: 200,
  keywords: SECTION_KEYWORDS.android,
  component: lazy(() => import("../../android/AndroidPreferences")),
});
