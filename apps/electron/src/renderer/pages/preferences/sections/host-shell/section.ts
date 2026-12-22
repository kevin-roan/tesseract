import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { HOST_SHELL_LABELS } from "../../host-shell/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "host-shell",
  title: HOST_SHELL_LABELS.title,
  icon: "terminal",
  group: "connections",
  order: 120,
  keywords: SECTION_KEYWORDS["host-shell"],
  component: lazy(() => import("../../host-shell/HostShellPreferences")),
});
