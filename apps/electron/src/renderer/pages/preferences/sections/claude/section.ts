import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { SECTION_LABELS } from "../../claude/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "claude",
  title: SECTION_LABELS.title,
  icon: "agents",
  group: "general",
  order: 20,
  keywords: SECTION_KEYWORDS.claude,
  component: lazy(() => import("../../claude/ClaudePreferences")),
});
