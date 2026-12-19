import { Platform } from "react-native";
import type { InputMode, SttProfile, SttProvider } from "@tesseract/protocol";
import {
  ArrowDownLeftIcon,
  ArrowDownRightIcon,
  ArrowUpLeftIcon,
  ArrowUpRightIcon,
  CloudIcon,
  CpuIcon,
  CursorClickIcon,
  EyeSlashIcon,
  DeviceMobileIcon,
  HandPointingIcon,
  MoonIcon,
  SunIcon,
  type Icon,
} from "phosphor-react-native";

import type { IslandPlacement } from "@/features/island/types";

import type { AppearancePreference, ChoiceOption } from "../types";

export const SETTINGS_STORE_NAME = "tesseract.settings";
export const SETTINGS_STORE_VERSION = 1;
export const DEFAULT_STT_PROVIDER: SttProvider = "gemini";
export const DEFAULT_APPEARANCE: AppearancePreference = "dark";
export const APPEARANCE_PREFERENCES = ["system", "light", "dark"] as const satisfies readonly AppearancePreference[];

export const STT_PROVIDER_ICONS: Record<SttProvider, Icon> = { gemini: CloudIcon, native: CpuIcon };

export const STT_PROFILE_LABELS: Record<SttProfile, string> = {
  off: "Off",
  eco: "Eco",
  balanced: "Balanced",
  performance: "Performance",
};

export const APPEARANCE_OPTIONS: ChoiceOption[] = [
  { id: "system", label: "System", icon: DeviceMobileIcon },
  { id: "light", label: "Light", icon: SunIcon },
  { id: "dark", label: "Dark", icon: MoonIcon },
] satisfies (ChoiceOption & { id: AppearancePreference })[];

export const INPUT_MODE_OPTIONS: ChoiceOption[] = [
  { id: "trackpad", label: "Trackpad", icon: CursorClickIcon },
  { id: "touch", label: "Touch", icon: HandPointingIcon },
] satisfies (ChoiceOption & { id: InputMode })[];

const SYSTEM_ACTIVITY = Platform.OS === "ios" ? "Dynamic Island" : "notification";

export const ISLAND_PLACEMENT_OPTIONS: ChoiceOption[] = [
  { id: "topLeft", label: "Top left", icon: ArrowUpLeftIcon },
  { id: "topRight", label: "Top right", icon: ArrowUpRightIcon },
  { id: "bottomLeft", label: "Bottom left", icon: ArrowDownLeftIcon },
  { id: "bottomRight", label: "Bottom right", icon: ArrowDownRightIcon },
  { id: "hidden", label: `${Platform.OS === "ios" ? "Dynamic Island" : "Notification"} only`, icon: EyeSlashIcon },
] satisfies (ChoiceOption & { id: IslandPlacement })[];

export const SETTINGS_COPY = {
  screenTitle: "Settings",
  accountsTitle: "Accounts",
  preferencesTitle: "Preferences",
  sttTitle: "Speech to text",
  sttSubtitle: "Engine for voice messages",
  sttEngineTitle: "Engine",
  sttProviderLabels: { gemini: "Gemini", native: "Native" } satisfies Record<SttProvider, string>,
  providerFootnote: "Saved on this device. Every voice message you record uses this engine.",
  geminiDetail: (model: string) =>
    `Cloud transcription via ${model}. Falls back to the computer's whisper.cpp if the key is missing, expired or out of quota.`,
  geminiNoKey: "No key",
  nativeDetail: "whisper.cpp on the computer. Private, runs on its CPU.",
  geminiMissingTitle: "Gemini isn't set up",
  geminiMissing: "Add a Gemini API key below, otherwise voice messages use Native transcription.",
  geminiKeyLabel: "Gemini API key",
  geminiKeyPlaceholder: "AIza…",
  geminiKeyHint: {
    settings: "A key is saved on the computer. Paste a new one to replace it.",
    none: "Stored on the computer and shared with the desktop app. Get one at aistudio.google.com.",
  },
  geminiKeySave: "Save key",
  geminiKeyRemove: "Remove",
  geminiModelLabel: "Gemini model",
  geminiModelPlaceholder: "gemini-3.5-flash-lite",
  geminiModelHint: (model: string) => `Currently ${model}. If Google retires it, voice notes fall back to Native until you enter a supported model.`,
  geminiModelSave: "Save model",
  geminiModelReset: "Use default",
  profileTitle: "Native engine",
  profileFootnote: "How much of the computer's CPU whisper.cpp may use.",
  profileOff: "Native transcription is turned off",
  profileDetail: (model: string, threads: number) => `${model} model · ${threads} ${threads === 1 ? "thread" : "threads"}`,
  profileMissing: "Not installed",
  saving: "Saving…",
  sttFailed: "Couldn't load the speech-to-text settings",
  retry: "Try again",
  appearanceTitle: "Appearance",
  appearanceLabel: "Theme",
  appearanceFootnote: "System follows the light or dark setting of this device.",
  inputModeLabel: "Display input",
  inputModeFootnote: "How touches drive a remote screen.",
  islandPlacementLabel: "Work indicator",
  islandPlacementFootnote: "Where the work indicator starts in the app. Drag it anywhere and it docks to the nearest edge.",
  liveActivityLabel: Platform.OS === "ios" ? "Live Activity" : "Ongoing notification",
  liveActivityFootnote: `Shows runs and commands in the ${SYSTEM_ACTIVITY} and on the lock screen.`,
} as const;

export const ABOUT_COPY = {
  title: "About",
  appName: "Tesseract",
  entryTitle: "About Tesseract",
  entrySubtitle: (version: string, channel: string) => `Version ${version} · ${channel}`,
  sectionTitle: "About",
  appTitle: "Application",
  updatesTitle: "Over-the-air updates",
  version: "Version",
  build: "Build",
  channel: "Release channel",
  runtime: "Runtime version",
  update: "Running update",
  published: "Published",
  launch: "Launched from",
  platform: "Platform",
  environment: "Environment",
  noChannel: "None",
  embedded: "Embedded bundle",
  downloaded: "Downloaded update",
  unknown: "Unknown",
  devEnvironment: "Development",
  releaseEnvironment: "Release",
  disabledTitle: "Updates are off in this build",
  disabledMessage: "Development builds and the dev server don't load EAS updates. Install a preview or production build to receive them.",
  emergencyTitle: "Running the embedded bundle after an error",
  checkLabel: "Check for updates",
  restartLabel: "Restart to update",
  checking: "Checking for updates…",
  downloading: "Downloading the update…",
  upToDate: "This is the latest update for this channel and runtime.",
  noCheck: "Updates are checked each time the app starts.",
  pending: "A new update is downloaded. Restart to start using it.",
  checkFailed: "Couldn't check for updates",
  downloadFailed: "Couldn't download the update",
  lastChecked: (time: string) => `Last checked ${time}`,
  developerTitle: "Developer",
  website: "Website",
  github: "GitHub",
} as const;

export const DEVELOPER = {
  name: "Kevin Roan",
  website: "https://kevinroan.com",
  github: "https://github.com/kevin-roan",
} as const;

export const UPDATE_SHEET_COPY = {
  title: "Update available",
  message: "A new version of Tesseract is ready. Installing restarts the app, which takes a few seconds.",
  published: (time: string) => `Published ${time}`,
  install: "Install update",
  later: "Later",
  failed: "Couldn't install the update",
} as const;

export const UPDATE_PROMPT_HIDDEN_ROUTES = ["/welcome", "/pair", "/host"] as const;
