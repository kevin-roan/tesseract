import type { Segment } from "@/components/ui/segmented-control";

import type { DesktopAccess } from "../types";
import { DESKTOP_COPY, DESKTOP_ICONS, DESKTOP_VIEW_COPY } from "./content";
import type { ControlToggle } from "./view";

/** What a tap on a source opens it with. */
export const ACCESS_SEGMENTS: readonly Segment<DesktopAccess>[] = [
  { value: "control", label: DESKTOP_COPY.accessLabels.control, icon: DESKTOP_ICONS.access.control },
  { value: "view", label: DESKTOP_COPY.accessLabels.view, icon: DESKTOP_ICONS.access.view },
];

export function controlSegments({ canControl, note }: ControlToggle): Segment<DesktopAccess>[] {
  return [
    { value: "view", label: DESKTOP_VIEW_COPY.view, icon: DESKTOP_ICONS.access.view },
    {
      value: "control",
      label: DESKTOP_VIEW_COPY.control,
      icon: DESKTOP_ICONS.access.control,
      disabled: !canControl,
      accessibilityHint: note ?? undefined,
    },
  ];
}
