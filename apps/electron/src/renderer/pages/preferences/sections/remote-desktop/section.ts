import { lazy } from "react";
import { definePreferencesSection } from "../../../../app/define";
import { REMOTE_DESKTOP_LABELS } from "../../remote-desktop/labels";
import { SECTION_KEYWORDS } from "../../labels";

export default definePreferencesSection({
  id: "remote-desktop",
  title: REMOTE_DESKTOP_LABELS.title,
  icon: "display",
  group: "connections",
  order: 130,
  keywords: SECTION_KEYWORDS["remote-desktop"],
  component: lazy(() => import("../../remote-desktop/RemoteDesktopPreferences")),
});
