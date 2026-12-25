import type { PreferencesSectionId } from "../../../shared/routes";
import type { PreferencesGroupId } from "../../app/define";

export const PREFERENCES_LABELS = {
  title: "Settings",
  close: "Close",
  search: "Search",
  searchLabel: "Search settings",
  results: "Search results",
  noResults: "No settings found",
  separator: "/",
} as const;

export const PREFERENCES_GROUP_LABELS: Readonly<Record<PreferencesGroupId, string | null>> = {
  general: null,
  connections: "Connections",
  devices: "Devices",
  sandbox: "Sandbox",
};

export const SECTION_KEYWORDS: Readonly<Record<PreferencesSectionId, readonly string[]>> = {
  appearance: ["theme", "color", "dark mode", "light mode", "font"],
  keybindings: ["keyboard", "shortcuts", "hotkeys", "vim", "prefix"],
  providers: ["agent", "codex", "opencode", "antigravity", "cursor", "claude", "model", "effort", "api key", "environment"],
  claude: ["agent", "login", "token", "usage", "chat titles"],
  stt: ["voice", "microphone", "dictation", "transcription", "whisper"],
  "read-aloud": ["speech", "voice", "speak", "listen", "text to speech", "tts", "speed", "piper", "model", "download"],
  about: ["version", "updates", "cli", "command line", "files", "advanced"],
  connection: ["controller", "machines", "api url", "token", "pairing", "phones", "qr"],
  account: ["profile", "sign in", "sign out", "tailscale", "login"],
  "host-shell": ["terminal", "server", "token", "tailnet", "network", "log"],
  "remote-desktop": ["screen sharing", "control", "view", "display"],
  android: ["emulator", "sdk", "java", "virtual device", "avd"],
  "dynamic-island": ["live activity", "iphone", "ios", "apns", "push"],
  containers: ["docker", "tailnet policy"],
  sandbox: ["docker", "image", "build", "rebuild"],
};
