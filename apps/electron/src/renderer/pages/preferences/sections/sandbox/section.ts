import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { SANDBOX_SETTINGS_LABELS } from "../../sandbox/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "sandbox",
  title: SANDBOX_SETTINGS_LABELS.title,
  icon: "sandbox",
  group: "sandbox",
  order: 310,
  keywords: SECTION_KEYWORDS.sandbox,
  component: lazy(() => import("../../sandbox/SandboxPreferences")),
});
