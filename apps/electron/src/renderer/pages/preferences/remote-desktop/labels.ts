import type { DesktopPolicy } from "@tesseract/protocol";
import type { RemoteDesktopConnection, RemoteDesktopPermission } from "../../../../shared/contracts/remoteDesktop";

export const REMOTE_DESKTOP_LABELS = {
  title: "Remote desktop",
  policyGroup: "Access from your phones",
  policyDescription:
    "Paired phones can view this computer's screens and windows from the Machine tab. Only this setting and your answer here decide; a phone cannot change it.",
  statusGroup: "Status",
  connection: "Host shell",
  capture: "Screen capture",
  input: "Mouse and keyboard",
  ready: "Ready",
  checking: "Checking…",
  unavailable: "Not available",
  notesGroup: "On this computer",
  permissionsGroup: "macOS permissions",
  open: "Open Settings",
  saveFailed: (error: string) => `Couldn't change remote desktop access: ${error}`,
} as const;

export const POLICY_LABELS: Record<DesktopPolicy, { title: string; subtitle: string }> = {
  off: { title: "Off", subtitle: "Nobody can see or control this computer" },
  ask: { title: "Ask every time", subtitle: "You allow each phone to view, and separately to control" },
  view: { title: "Allow viewing", subtitle: "Paired phones view without asking; control still asks" },
  control: { title: "Allow viewing and control", subtitle: "Paired phones view and control without asking" },
};

export const CONNECTION_LABELS: Record<RemoteDesktopConnection, string> = {
  idle: "Not running. Turn it on in Host shell",
  connecting: "Connecting…",
  connected: "Connected",
  replaced: "Another Tesseract app on this computer is sharing",
};

export const PERMISSION_LABELS: Record<RemoteDesktopPermission, { title: string; subtitle: string }> = {
  screen: { title: "Screen Recording", subtitle: "Needed to view this Mac. Reopen Tesseract after allowing it" },
  accessibility: { title: "Accessibility", subtitle: "Needed to control this Mac" },
};

export const PLATFORM_NOTES = {
  hyprland: [{ title: "Hyprland", subtitle: "Screens and windows are captured with grim. Control needs the ydotool service, and wtype for typing. Opening a window for control switches to its workspace" }],
  wayland: [
    { title: "Choosing the screen", subtitle: "Wayland does not list screens and windows. When a phone starts viewing, this computer asks which screen to share" },
    { title: "Control on Wayland", subtitle: "Needs ydotool with ydotoold running and access to /dev/uinput. Pointer positions can be off; an X11 session is exact" },
  ],
  x11: [{ title: "Control on X11", subtitle: "Uses xdotool, which your package manager provides" }],
  win32: [{ title: "Apps running as administrator", subtitle: "Windows blocks input to them unless Tesseract also runs as administrator. The sign-in and UAC screens can't be shared" }],
} as const;
