import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { ACCOUNT_LABELS } from "../../account/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "account",
  title: ACCOUNT_LABELS.title,
  icon: "assignee",
  group: "connections",
  order: 110,
  keywords: SECTION_KEYWORDS.account,
  component: lazy(() => import("../../account/AccountPreferences")),
});
