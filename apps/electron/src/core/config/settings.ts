import { DESKTOP_POLICIES, type DesktopPolicy } from "@tesseract/protocol";
import type { AppSettings } from "../../shared/contracts/app";
import { HOST_TAILNET_MODES, type HostTailnetMode } from "../../shared/contracts/tailnet";
import { formatFeatureList, FEATURES_SETTINGS_KEY, resolveFeatures } from "../../shared/features";
import { parseKeybindingOverrides, parseStroke, parseVimEscape } from "../../shared/keybindings";
import { resolveCodeFontId, resolveInterfaceFontId } from "../../shared/fonts";
import type { Appearance, WindowKind, WindowZoom } from "../../shared/runtime";
import { resolveThemeId } from "../../shared/themes";
import {
  APPEARANCES,
  DEFAULT_SETTINGS,
  SIDEBAR_WIDTH_DEFAULT,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEPS,
} from "../../shared/defaults";
import { clampSpeechRate } from "../../shared/speech";
import type { ConfigData } from "./store";

export {
  APPEARANCES,
  DEFAULT_SETTINGS,
  SIDEBAR_WIDTH_DEFAULT,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEPS,
};

export const SETTINGS_KEYS = {
  appearance: "appearance",
  darkTheme: "darkTheme",
  lightTheme: "lightTheme",
  interfaceFont: "interfaceFont",
  codeFont: "codeFont",
  zoom: "zoom",
  windowZoom: "windowZoom",
  sidebarWidth: "sidebarWidth",
  sidebarHidden: "sidebarHidden",
  hostShellAutostart: "host_shell_autostart",
  hostShellIos: "host_shell_ios",
  hostTailnet: "host_tailnet",
  sandboxAutostart: "sandboxAutostart",
  features: FEATURES_SETTINGS_KEY,
  incognito: "incognito",
  claudeChatTitles: "claudeChatTitles",
  remoteDesktopPolicy: "remoteDesktopPolicy",
  apnsKeyFile: "apnsKeyFile",
  apnsTeamId: "apnsTeamId",
  vimMode: "vimMode",
  vimEscape: "vimEscape",
  keyPrefix: "keyPrefix",
  keyLeader: "keyLeader",
  keybindings: "keybindings",
  readAloudRate: "readAloudRate",
  readAloudVoice: "readAloudVoice",
} as const satisfies Record<keyof AppSettings, string>;

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function clampZoom(value: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value));
}

export function stepZoom(current: number, direction: -1 | 0 | 1): number {
  if (direction === 0) return 1;
  if (direction > 0) return ZOOM_STEPS.find((step) => step > current + 1e-9) ?? ZOOM_MAX;
  return [...ZOOM_STEPS].reverse().find((step) => step < current - 1e-9) ?? ZOOM_MIN;
}

function parseWindowZoom(value: unknown): WindowZoom {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([, zoom]) => isNumber(zoom)).map(([kind, zoom]) => [kind, clampZoom(zoom as number)]));
}

/** The chat preview cannot take the focus, so it follows the floating chat it opens from. */
function zoomOwner(kind: WindowKind): WindowKind {
  return kind === "preview" ? "float" : kind;
}

export function zoomForWindow(settings: Pick<AppSettings, "zoom" | "windowZoom">, kind: WindowKind): number {
  return kind === "main" ? settings.zoom : (settings.windowZoom[zoomOwner(kind)] ?? DEFAULT_SETTINGS.zoom);
}

export function zoomPatch(settings: Pick<AppSettings, "windowZoom">, kind: WindowKind, zoom: number): Partial<AppSettings> {
  return kind === "main" ? { zoom } : { windowZoom: { ...settings.windowZoom, [zoomOwner(kind)]: zoom } };
}

export function clampSidebarWidth(value: unknown): number {
  if (!isNumber(value)) return SIDEBAR_WIDTH_DEFAULT;
  return Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, Math.round(value)));
}

export function settingsFromConfig(data: ConfigData): AppSettings {
  const appearance = data[SETTINGS_KEYS.appearance];
  const zoom = data[SETTINGS_KEYS.zoom];
  const sandboxAutostart = data[SETTINGS_KEYS.sandboxAutostart];
  const hostTailnet = data[SETTINGS_KEYS.hostTailnet];
  const features = data[SETTINGS_KEYS.features];
  const claudeChatTitles = data[SETTINGS_KEYS.claudeChatTitles];
  const remoteDesktopPolicy = data[SETTINGS_KEYS.remoteDesktopPolicy];
  const apnsKeyFile = data[SETTINGS_KEYS.apnsKeyFile];
  const apnsTeamId = data[SETTINGS_KEYS.apnsTeamId];
  const readAloudVoice = data[SETTINGS_KEYS.readAloudVoice];
  return {
    appearance: APPEARANCES.includes(appearance as Appearance) ? (appearance as Appearance) : DEFAULT_SETTINGS.appearance,
    darkTheme: resolveThemeId(data[SETTINGS_KEYS.darkTheme], "dark"),
    lightTheme: resolveThemeId(data[SETTINGS_KEYS.lightTheme], "light"),
    interfaceFont: resolveInterfaceFontId(data[SETTINGS_KEYS.interfaceFont]),
    codeFont: resolveCodeFontId(data[SETTINGS_KEYS.codeFont]),
    zoom: isNumber(zoom) ? clampZoom(zoom) : DEFAULT_SETTINGS.zoom,
    windowZoom: parseWindowZoom(data[SETTINGS_KEYS.windowZoom]),
    sidebarWidth: clampSidebarWidth(data[SETTINGS_KEYS.sidebarWidth]),
    sidebarHidden: data[SETTINGS_KEYS.sidebarHidden] === true,
    hostShellAutostart: data[SETTINGS_KEYS.hostShellAutostart] === true,
    hostShellIos: data[SETTINGS_KEYS.hostShellIos] === true,
    hostTailnet: HOST_TAILNET_MODES.includes(hostTailnet as HostTailnetMode) ? (hostTailnet as HostTailnetMode) : DEFAULT_SETTINGS.hostTailnet,
    sandboxAutostart: typeof sandboxAutostart === "boolean" ? sandboxAutostart : DEFAULT_SETTINGS.sandboxAutostart,
    features: formatFeatureList(resolveFeatures({ settings: typeof features === "string" ? features : null })),
    incognito: data[SETTINGS_KEYS.incognito] === true,
    claudeChatTitles: typeof claudeChatTitles === "boolean" ? claudeChatTitles : DEFAULT_SETTINGS.claudeChatTitles,
    remoteDesktopPolicy: DESKTOP_POLICIES.includes(remoteDesktopPolicy as DesktopPolicy)
      ? (remoteDesktopPolicy as DesktopPolicy)
      : DEFAULT_SETTINGS.remoteDesktopPolicy,
    apnsKeyFile: typeof apnsKeyFile === "string" ? apnsKeyFile : DEFAULT_SETTINGS.apnsKeyFile,
    apnsTeamId: typeof apnsTeamId === "string" ? apnsTeamId : DEFAULT_SETTINGS.apnsTeamId,
    vimMode: data[SETTINGS_KEYS.vimMode] === true,
    vimEscape: parseVimEscape(data[SETTINGS_KEYS.vimEscape]),
    keyPrefix: parseStroke(data[SETTINGS_KEYS.keyPrefix], DEFAULT_SETTINGS.keyPrefix),
    keyLeader: parseStroke(data[SETTINGS_KEYS.keyLeader], DEFAULT_SETTINGS.keyLeader),
    keybindings: parseKeybindingOverrides(data[SETTINGS_KEYS.keybindings]),
    readAloudRate: clampSpeechRate(data[SETTINGS_KEYS.readAloudRate]),
    readAloudVoice: typeof readAloudVoice === "string" ? readAloudVoice : DEFAULT_SETTINGS.readAloudVoice,
  };
}

export function applySettingsPatch(data: ConfigData, patch: Partial<AppSettings>): ConfigData {
  const next = { ...data };
  for (const [key, value] of Object.entries(patch) as [keyof AppSettings, AppSettings[keyof AppSettings]][]) {
    if (value === undefined) continue;
    next[SETTINGS_KEYS[key]] = value;
  }
  return next;
}
