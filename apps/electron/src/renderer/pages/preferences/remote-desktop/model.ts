import { DESKTOP_POLICIES, type DesktopPolicy } from "@tesseract/protocol";
import type { RemoteDesktopState } from "../../../../shared/contracts/remoteDesktop";
import type { RadioChoice } from "../../../components/RadioRows";
import type { PropertyListItem } from "../shared/PropertyList";
import { CONNECTION_LABELS, PLATFORM_NOTES, POLICY_LABELS, REMOTE_DESKTOP_LABELS as L } from "./labels";

export const POLICY_CHOICES: readonly RadioChoice<DesktopPolicy>[] = DESKTOP_POLICIES.map((id) => ({ id, ...POLICY_LABELS[id] }));

export function statusItems(state: RemoteDesktopState | null): PropertyListItem[] {
  if (!state) return [{ key: L.connection, value: L.checking }];
  const { capture, captureReason, input, inputReason } = state.capabilities;
  return [
    { key: L.connection, value: CONNECTION_LABELS[state.connection] },
    { key: L.capture, value: capture ? L.ready : (captureReason ?? L.unavailable) },
    { key: L.input, value: input ? L.ready : (inputReason ?? L.unavailable) },
  ];
}

export function platformNotes(state: RemoteDesktopState | null): readonly { title: string; subtitle: string }[] {
  if (state?.platform === "win32") return PLATFORM_NOTES.win32;
  if (state?.displayServer === "wayland" && state.capabilities.windows) return PLATFORM_NOTES.hyprland;
  return state?.displayServer ? PLATFORM_NOTES[state.displayServer] : [];
}
