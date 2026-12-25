import type { AppSettings } from "./contracts/app";
import { DEFAULT_KEY_LEADER, DEFAULT_KEY_PREFIX, DEFAULT_VIM_ESCAPE } from "./keybindings";
import { DEFAULT_CODE_FONT, DEFAULT_INTERFACE_FONT } from "./fonts";
import type { Appearance } from "./runtime";
import { SPEECH_RATE } from "./speech";
import { DEFAULT_THEME } from "./themes";

export const ZOOM_STEPS = [0.67, 0.75, 0.8, 0.9, 1.0, 1.1, 1.25, 1.5, 1.75, 2.0] as const;
export const ZOOM_MIN = 0.67;
export const ZOOM_MAX = 2.0;
export const SIDEBAR_WIDTH_DEFAULT = 244;
export const SIDEBAR_WIDTH_MIN = 200;
export const SIDEBAR_WIDTH_MAX = 420;
export const APPEARANCES: readonly Appearance[] = ["system", "light", "dark"];

export const DEFAULT_SETTINGS: AppSettings = {
  appearance: "dark",
  darkTheme: DEFAULT_THEME.dark,
  lightTheme: DEFAULT_THEME.light,
  interfaceFont: DEFAULT_INTERFACE_FONT,
  codeFont: DEFAULT_CODE_FONT,
  zoom: 1,
  windowZoom: {},
  sidebarWidth: SIDEBAR_WIDTH_DEFAULT,
  sidebarHidden: false,
  hostShellAutostart: false,
  hostShellIos: false,
  hostTailnet: "auto",
  sandboxAutostart: true,
  features: "",
  incognito: false,
  claudeChatTitles: true,
  remoteDesktopPolicy: "ask",
  apnsKeyFile: "",
  apnsTeamId: "",
  vimMode: false,
  vimEscape: DEFAULT_VIM_ESCAPE,
  keyPrefix: DEFAULT_KEY_PREFIX,
  keyLeader: DEFAULT_KEY_LEADER,
  keybindings: {},
  readAloudRate: SPEECH_RATE.default,
  readAloudVoice: "",
};
