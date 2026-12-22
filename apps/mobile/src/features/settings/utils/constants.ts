import { Platform } from "react-native";
import { STT_PROVIDERS, type InputMode, type SttProfile, type SttProvider } from "@tesseract/protocol";
import {
  AppleLogoIcon,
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

import type { Segment } from "@/components/ui/segmented-control";
import type { IslandPlacement } from "@/features/island/types";

import type { AppearancePreference, ChoiceOption, SpeechEngine } from "../types";

export const SETTINGS_STORE_NAME = "tesseract.settings";
export const SETTINGS_STORE_VERSION = 2;
/** iPhones get push notifications; the Dynamic Island is opt-in. */
export const DEFAULT_LIVE_ACTIVITY = Platform.OS !== "ios";
export const DEFAULT_STT_PROVIDER: SttProvider = "gemini";
export const DEFAULT_APPEARANCE: AppearancePreference = "dark";
export const APPEARANCE_PREFERENCES = ["system", "light", "dark"] as const satisfies readonly AppearancePreference[];

export const SPEECH_ENGINES = [...STT_PROVIDERS, "apple"] as const satisfies readonly SpeechEngine[];

export const STT_PROVIDER_ICONS: Record<SpeechEngine, Icon> = { gemini: CloudIcon, native: CpuIcon, apple: AppleLogoIcon };

export const STT_PROFILE_LABELS: Record<SttProfile, string> = {
  off: "Off",
  eco: "Eco",
  balanced: "Balanced",
  performance: "Performance",
};

export const APPEARANCE_SEGMENTS: readonly Segment<AppearancePreference>[] = [
  { value: "system", label: "System", icon: DeviceMobileIcon },
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
];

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
  { id: "hidden", label: Platform.OS === "ios" ? "Hidden" : "Notification only", icon: EyeSlashIcon },
] satisfies (ChoiceOption & { id: IslandPlacement })[];

export const SETTINGS_COPY = {
  screenTitle: "Settings",
  accountsTitle: "Accounts",
  preferencesTitle: "Preferences",
  sttTitle: "Speech to text",
  sttSubtitle: "Engine for voice messages",
  sttEngineTitle: "Engine",
  sttProviderLabels: { gemini: "Gemini", native: "Native", apple: "Apple dictation" } satisfies Record<SpeechEngine, string>,
  providerFootnote: "Saved on this device. Every voice message you record uses this engine.",
  geminiDetail: (model: string) =>
    `Cloud transcription via ${model}. Falls back to the computer's whisper.cpp if the key is missing, expired or out of quota.`,
  geminiNoKey: "No key",
  nativeDetail: "whisper.cpp on the computer. Private, runs on its CPU.",
  appleDetail: "Shows your words as you speak, using the speech recognition built into this device. No recording is attached.",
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
  appearanceModeTitle: "Mode",
  appearanceFootnote: "System follows the light or dark setting of this device.",
  darkThemeTitle: "Dark theme",
  darkThemeFootnote: "Used in dark mode, or when this device is dark.",
  lightThemeTitle: "Light theme",
  lightThemeFootnote: "Used in light mode, or when this device is light.",
  inputModeLabel: "Display input",
  inputModeFootnote: "How touches drive a remote screen.",
  islandPlacementLabel: "Chat button",
  islandPlacementFootnote: "Where the floating chat button starts in the app. Drag it anywhere and it docks to the nearest edge.",
  floatingChatTitle: "Floating chat",
  floatingChatFootnote:
    Platform.OS === "ios"
      ? "iOS only lets the chat float inside Tesseract. Over other apps, use the Dynamic Island, or the Ask Tesseract shortcut with Back Tap or the Action button."
      : "The bubble opens the chat over any app. Android asks once for permission to display over other apps.",
  shakeToChatLabel: "Shake to open chat",
  floatOverAppsLabel: "Float over other apps",
  floatOverAppsDenied: "Allow Tesseract to display over other apps, then turn this on again.",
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
  diagnosticsTitle: "Diagnostics",
  diagnosticsFootnote: "The log covers this session and the one before the last launch: app state, connections to your computer, the Tesseract Network and warnings.",
  logsSend: "Send logs to computer",
  logsSendSubtitle: (name: string) => `To ${name} with Taildrop, in Downloads/Tesseract`,
  logsNoComputer: "Connect to a computer on the Tesseract Network to send logs",
  logsSent: (file: string, name: string) => `Sent ${file} to ${name}`,
  logsShare: "Share logs",
  logsShareSubtitle: "Save or send the log file with another app",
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
