import { ArrowsOutSimpleIcon, HourglassMediumIcon, MinusIcon, MonitorIcon, NotchesIcon, XIcon, type Icon } from "phosphor-react-native";

import { DESKTOP_ICONS, DESKTOP_VIEW_COPY } from "@/features/remote-desktop/utils/content";
import type { ControlToggle } from "@/features/remote-desktop/utils/view";

export const FLOATING_SCREEN_COPY = {
  expand: "Open full screen",
  minimize: "Minimize",
  close: "Close",
  resize: "Resize",
  askControl: "View only. Switch to control",
  viewOnly: "Controlling. Switch to view only",
  cancelControl: "Waiting for approval. Cancel",
  reconnect: DESKTOP_VIEW_COPY.retry,
  bubbleHint: "Shows the floating screen. Hold to close it",
  named: (name: string, state: string) => `${name}, ${state}`,
} as const;

export const FLOATING_SCREEN_ICONS = {
  bubble: MonitorIcon,
  expand: ArrowsOutSimpleIcon,
  minimize: MinusIcon,
  close: XIcon,
  resize: NotchesIcon,
  pending: HourglassMediumIcon,
} as const;

export const BUBBLE_CLOSE_ACTION = "close";

export const BUBBLE_ACTIONS = [{ name: BUBBLE_CLOSE_ACTION, label: FLOATING_SCREEN_COPY.close }];

export type AccessButton = { icon: Icon; label: string; active: boolean; disabled: boolean };

/** The view/control button: its icon is what the window does now, its label what a tap does. */
export function accessButton({ value, pending, canControl, note }: ControlToggle): AccessButton {
  if (pending) return { icon: FLOATING_SCREEN_ICONS.pending, label: FLOATING_SCREEN_COPY.cancelControl, active: true, disabled: false };
  if (value === "control") return { icon: DESKTOP_ICONS.access.control, label: FLOATING_SCREEN_COPY.viewOnly, active: true, disabled: false };
  return { icon: DESKTOP_ICONS.access.view, label: canControl ? FLOATING_SCREEN_COPY.askControl : (note ?? FLOATING_SCREEN_COPY.askControl), active: false, disabled: !canControl };
}
