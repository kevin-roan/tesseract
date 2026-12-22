import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { CONTAINERS_SETTINGS_LABELS } from "../../containers/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "containers",
  title: CONTAINERS_SETTINGS_LABELS.title,
  icon: "server",
  group: "sandbox",
  order: 300,
  keywords: SECTION_KEYWORDS.containers,
  component: lazy(() => import("../../containers/ContainersPreferences")),
});
