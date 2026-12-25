import { isAbsolute } from "node:path";
import { DESKTOP_POLICIES, type DesktopPolicy } from "@tesseract/protocol";
import { ANDROID_CONFIG_KEYS, isValidAvdName, withAndroidConfig } from "../src/core/android";
import {
  APPEARANCES,
  applySettingsPatch,
  clampSidebarWidth,
  LEGACY_URL_KEY,
  SETTINGS_KEYS,
  withConnection,
  ZOOM_MAX,
  ZOOM_MIN,
  type ConfigData,
} from "../src/core/config";
import { inputFromPairingLink, SEALED_TOKEN_KEY, TOKEN_KEY } from "../src/core/connection";
import type { PathEnvironment } from "../src/core/paths";
import { SANDBOX_CONFIG_KEYS } from "../src/core/sandbox";
import type { AppSettings } from "../src/shared/contracts/app";
import { HOST_TAILNET_MODES, type HostTailnetMode } from "../src/shared/contracts/tailnet";
import { parseFeatureList } from "../src/shared/features";
import { CODE_FONT_IDS, INTERFACE_FONT_IDS, type CodeFontId, type InterfaceFontId } from "../src/shared/fonts";
import { parseKeybindingOverrides, VIM_ESCAPE_MAX, type KeybindingOverrides } from "../src/shared/keybindings";
import type { Appearance, WindowKind, WindowZoom } from "../src/shared/runtime";
import { SPEECH_RATE } from "../src/shared/speech";
import { isThemeId, themeById, themesFor, type ThemeMode } from "../src/shared/themes";
import { REDACTED_KEYS, REDACTED_VALUE } from "./constants";
import { CLI_LABELS } from "./labels";
import { AGENT_MODE_CYCLE, CLI_PREF_KEYS, DIFF_LAYOUTS } from "./tui/constants";
import { UsageError } from "./types";

const EXPECTED = CLI_LABELS.config.expected;
const TRUE_WORDS = ["true", "1", "yes", "on"];
const FALSE_WORDS = ["false", "0", "no", "off"];
const LINK_KEY = "link";
const WINDOW_KINDS: readonly WindowKind[] = [
  "main",
  "onboarding",
  "snapshot",
  "device",
  "chat",
  "float",
  "preview",
  "capture",
  "approval",
];
const PRINTABLE_ASCII = /^[\x21-\x7e]+$/;

export interface ConfigKey {
  key: string;
  aliases?: readonly string[];
  expected: string;
  readOnly?: boolean;
  set?(data: ConfigData, raw: string, paths: PathEnvironment): ConfigData;
  unset?(data: ConfigData, paths: PathEnvironment): ConfigData;
}

function invalid(key: string, expected: string): never {
  throw new UsageError(CLI_LABELS.config.invalid(key, expected));
}

export function parseBoolean(key: string, raw: string): boolean {
  const word = raw.trim().toLowerCase();
  if (TRUE_WORDS.includes(word)) return true;
  if (FALSE_WORDS.includes(word)) return false;
  return invalid(key, EXPECTED.boolean);
}

function parseNumber(key: string, raw: string, expected: string): number {
  const value = Number(raw.trim());
  if (!raw.trim() || !Number.isFinite(value)) invalid(key, expected);
  return value;
}

function text(key: string, raw: string): string {
  const value = raw.trim();
  if (!value) invalid(key, EXPECTED.text);
  return value;
}

function optionalText(raw: string): string {
  return raw.trim();
}

function parseEnum<T extends string>(key: string, raw: string, allowed: readonly T[], expected: string): T {
  const value = raw.trim();
  const match = allowed.find((item) => item === value || item.toLowerCase() === value.toLowerCase());
  if (!match) invalid(key, expected);
  return match;
}

function parseWindowZoomValue(key: string, raw: string): WindowZoom {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return invalid(key, EXPECTED.windowZoom);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return invalid(key, EXPECTED.windowZoom);
  const result: WindowZoom = {};
  for (const [kind, value] of Object.entries(parsed)) {
    if (!WINDOW_KINDS.includes(kind as WindowKind)) invalid(key, EXPECTED.windowZoom);
    if (typeof value !== "number" || !Number.isFinite(value) || value < ZOOM_MIN || value > ZOOM_MAX) {
      invalid(key, EXPECTED.windowZoom);
    }
    result[kind as WindowKind] = value;
  }
  return result;
}

function parseKeybindingsValue(key: string, raw: string): KeybindingOverrides {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return invalid(key, EXPECTED.keybindings);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return invalid(key, EXPECTED.keybindings);
  for (const [, bindings] of Object.entries(parsed)) {
    if (!Array.isArray(bindings)) invalid(key, EXPECTED.keybindings);
    for (const binding of bindings) {
      if (typeof binding !== "object" || binding === null || Array.isArray(binding)) invalid(key, EXPECTED.keybindings);
      const record = binding as Record<string, unknown>;
      if (typeof record.keys !== "string" || !record.keys.trim()) invalid(key, EXPECTED.keybindings);
      if (record.when !== undefined && typeof record.when !== "string") invalid(key, EXPECTED.keybindings);
    }
  }
  return parseKeybindingOverrides(parsed);
}

function parseVimEscapeValue(key: string, raw: string): string {
  const value = raw.trim();
  if (value === "") return "";
  if (value.length >= 2 && value.length <= VIM_ESCAPE_MAX && PRINTABLE_ASCII.test(value)) return value;
  return invalid(key, EXPECTED.vimEscape);
}

function parseStrokeValue(key: string, raw: string, allowEmpty: boolean): string {
  const value = raw.trim();
  if (!allowEmpty && !value) invalid(key, EXPECTED.nonEmptyStroke);
  if (/\s/.test(value)) invalid(key, allowEmpty ? EXPECTED.stroke : EXPECTED.nonEmptyStroke);
  return value;
}

function httpUrl(key: string, raw: string): string {
  try {
    const url = new URL(raw.trim());
    if (url.protocol === "http:" || url.protocol === "https:") return raw.trim();
  } catch {}
  return invalid(key, EXPECTED.url);
}

function themeKey(key: string, mode: ThemeMode, field: "darkTheme" | "lightTheme"): ConfigKey {
  const expected = EXPECTED.theme(themesFor(mode).map((theme) => theme.id).join(", "));
  return settingKey(key, expected, (raw) => {
    const value = raw.trim().toLowerCase();
    if (!isThemeId(value) || themeById(value).mode !== mode) invalid(key, expected);
    return { [field]: value };
  });
}

function without(data: ConfigData, ...keys: string[]): ConfigData {
  const next = { ...data };
  for (const key of keys) delete next[key];
  return next;
}

function settingKey(
  key: string,
  expected: string,
  parse: (raw: string) => Partial<AppSettings>,
  aliases?: readonly string[],
): ConfigKey {
  return {
    key,
    expected,
    ...(aliases ? { aliases } : {}),
    set: (data, raw) => applySettingsPatch(data, parse(raw)),
  };
}

function cliKey(key: string, expected: string, parse: (raw: string) => unknown): ConfigKey {
  return {
    key,
    expected,
    set: (data, raw) => ({ ...data, [key]: parse(raw) }),
  };
}

const INTERFACE_FONT_EXPECTED = EXPECTED.interfaceFont(INTERFACE_FONT_IDS.join(", "));
const CODE_FONT_EXPECTED = EXPECTED.codeFont(CODE_FONT_IDS.join(", "));
const HOST_TAILNET_EXPECTED = EXPECTED.hostTailnet(HOST_TAILNET_MODES.join(", "));
const DESKTOP_POLICY_EXPECTED = EXPECTED.remoteDesktopPolicy(DESKTOP_POLICIES.join(", "));
const SPEECH_RATE_EXPECTED = EXPECTED.speechRate(SPEECH_RATE.min, SPEECH_RATE.max);
const DIFF_LAYOUT_EXPECTED = EXPECTED.diffLayout(DIFF_LAYOUTS.join(", "));
const AGENT_MODE_EXPECTED = EXPECTED.agentMode(AGENT_MODE_CYCLE.join(", "));

export const CONFIG_KEYS: readonly ConfigKey[] = [
  settingKey(SETTINGS_KEYS.appearance, EXPECTED.appearance, (raw) => {
    const value = raw.trim().toLowerCase();
    if (!APPEARANCES.includes(value as Appearance)) invalid(SETTINGS_KEYS.appearance, EXPECTED.appearance);
    return { appearance: value as Appearance };
  }),
  themeKey(SETTINGS_KEYS.darkTheme, "dark", "darkTheme"),
  themeKey(SETTINGS_KEYS.lightTheme, "light", "lightTheme"),
  settingKey(SETTINGS_KEYS.interfaceFont, INTERFACE_FONT_EXPECTED, (raw) => ({
    interfaceFont: parseEnum<InterfaceFontId>(SETTINGS_KEYS.interfaceFont, raw, INTERFACE_FONT_IDS, INTERFACE_FONT_EXPECTED),
  })),
  settingKey(SETTINGS_KEYS.codeFont, CODE_FONT_EXPECTED, (raw) => ({
    codeFont: parseEnum<CodeFontId>(SETTINGS_KEYS.codeFont, raw, CODE_FONT_IDS, CODE_FONT_EXPECTED),
  })),
  settingKey(SETTINGS_KEYS.zoom, EXPECTED.zoom, (raw) => {
    const value = parseNumber(SETTINGS_KEYS.zoom, raw, EXPECTED.zoom);
    if (value < ZOOM_MIN || value > ZOOM_MAX) invalid(SETTINGS_KEYS.zoom, EXPECTED.zoom);
    return { zoom: value };
  }),
  settingKey(SETTINGS_KEYS.windowZoom, EXPECTED.windowZoom, (raw) => ({
    windowZoom: parseWindowZoomValue(SETTINGS_KEYS.windowZoom, raw),
  })),
  settingKey(SETTINGS_KEYS.sidebarWidth, EXPECTED.sidebarWidth, (raw) => ({
    sidebarWidth: clampSidebarWidth(parseNumber(SETTINGS_KEYS.sidebarWidth, raw, EXPECTED.sidebarWidth)),
  })),
  settingKey(SETTINGS_KEYS.sidebarHidden, EXPECTED.boolean, (raw) => ({
    sidebarHidden: parseBoolean(SETTINGS_KEYS.sidebarHidden, raw),
  })),
  settingKey(
    SETTINGS_KEYS.hostShellAutostart,
    EXPECTED.boolean,
    (raw) => ({ hostShellAutostart: parseBoolean(SETTINGS_KEYS.hostShellAutostart, raw) }),
    ["hostShellAutostart"],
  ),
  settingKey(
    SETTINGS_KEYS.hostShellIos,
    EXPECTED.boolean,
    (raw) => ({ hostShellIos: parseBoolean(SETTINGS_KEYS.hostShellIos, raw) }),
    ["hostShellIos"],
  ),
  settingKey(
    SETTINGS_KEYS.hostTailnet,
    HOST_TAILNET_EXPECTED,
    (raw) => ({ hostTailnet: parseEnum<HostTailnetMode>(SETTINGS_KEYS.hostTailnet, raw, HOST_TAILNET_MODES, HOST_TAILNET_EXPECTED) }),
    ["hostTailnet"],
  ),
  settingKey(SETTINGS_KEYS.sandboxAutostart, EXPECTED.boolean, (raw) => ({
    sandboxAutostart: parseBoolean(SETTINGS_KEYS.sandboxAutostart, raw),
  })),
  settingKey(SETTINGS_KEYS.features, EXPECTED.features, (raw) => {
    const features = parseFeatureList(raw);
    if (raw.trim() && features.length === 0) invalid(SETTINGS_KEYS.features, EXPECTED.features);
    return { features: features.join(",") };
  }),
  settingKey(SETTINGS_KEYS.incognito, EXPECTED.boolean, (raw) => ({
    incognito: parseBoolean(SETTINGS_KEYS.incognito, raw),
  })),
  settingKey(SETTINGS_KEYS.claudeChatTitles, EXPECTED.boolean, (raw) => ({
    claudeChatTitles: parseBoolean(SETTINGS_KEYS.claudeChatTitles, raw),
  })),
  settingKey(SETTINGS_KEYS.remoteDesktopPolicy, DESKTOP_POLICY_EXPECTED, (raw) => ({
    remoteDesktopPolicy: parseEnum<DesktopPolicy>(SETTINGS_KEYS.remoteDesktopPolicy, raw, DESKTOP_POLICIES, DESKTOP_POLICY_EXPECTED),
  })),
  settingKey(SETTINGS_KEYS.apnsKeyFile, EXPECTED.optionalText, (raw) => ({
    apnsKeyFile: optionalText(raw),
  })),
  settingKey(SETTINGS_KEYS.apnsTeamId, EXPECTED.optionalText, (raw) => ({
    apnsTeamId: optionalText(raw),
  })),
  settingKey(SETTINGS_KEYS.vimMode, EXPECTED.boolean, (raw) => ({
    vimMode: parseBoolean(SETTINGS_KEYS.vimMode, raw),
  })),
  settingKey(SETTINGS_KEYS.vimEscape, EXPECTED.vimEscape, (raw) => ({
    vimEscape: parseVimEscapeValue(SETTINGS_KEYS.vimEscape, raw),
  })),
  settingKey(SETTINGS_KEYS.keyPrefix, EXPECTED.stroke, (raw) => ({
    keyPrefix: parseStrokeValue(SETTINGS_KEYS.keyPrefix, raw, true),
  })),
  settingKey(SETTINGS_KEYS.keyLeader, EXPECTED.nonEmptyStroke, (raw) => ({
    keyLeader: parseStrokeValue(SETTINGS_KEYS.keyLeader, raw, false),
  })),
  settingKey(SETTINGS_KEYS.keybindings, EXPECTED.keybindings, (raw) => ({
    keybindings: parseKeybindingsValue(SETTINGS_KEYS.keybindings, raw),
  })),
  settingKey(SETTINGS_KEYS.readAloudRate, SPEECH_RATE_EXPECTED, (raw) => {
    const value = parseNumber(SETTINGS_KEYS.readAloudRate, raw, SPEECH_RATE_EXPECTED);
    if (value < SPEECH_RATE.min || value > SPEECH_RATE.max) invalid(SETTINGS_KEYS.readAloudRate, SPEECH_RATE_EXPECTED);
    return { readAloudRate: value };
  }),
  settingKey(SETTINGS_KEYS.readAloudVoice, EXPECTED.optionalText, (raw) => ({
    readAloudVoice: optionalText(raw),
  })),
  cliKey(CLI_PREF_KEYS.diffLayout, DIFF_LAYOUT_EXPECTED, (raw) =>
    parseEnum(CLI_PREF_KEYS.diffLayout, raw, DIFF_LAYOUTS, DIFF_LAYOUT_EXPECTED),
  ),
  cliKey(CLI_PREF_KEYS.sidebarOpen, EXPECTED.boolean, (raw) => parseBoolean(CLI_PREF_KEYS.sidebarOpen, raw)),
  cliKey(CLI_PREF_KEYS.showThinking, EXPECTED.boolean, (raw) => parseBoolean(CLI_PREF_KEYS.showThinking, raw)),
  cliKey(CLI_PREF_KEYS.showTools, EXPECTED.boolean, (raw) => parseBoolean(CLI_PREF_KEYS.showTools, raw)),
  cliKey(CLI_PREF_KEYS.followNvimPalette, EXPECTED.boolean, (raw) => parseBoolean(CLI_PREF_KEYS.followNvimPalette, raw)),
  cliKey(CLI_PREF_KEYS.defaultMode, AGENT_MODE_EXPECTED, (raw) =>
    parseEnum(CLI_PREF_KEYS.defaultMode, raw, AGENT_MODE_CYCLE, AGENT_MODE_EXPECTED),
  ),
  cliKey(CLI_PREF_KEYS.nvimTheme, EXPECTED.boolean, (raw) => parseBoolean(CLI_PREF_KEYS.nvimTheme, raw)),
  cliKey(CLI_PREF_KEYS.terminalTheme, EXPECTED.boolean, (raw) => parseBoolean(CLI_PREF_KEYS.terminalTheme, raw)),
  {
    key: ANDROID_CONFIG_KEYS.sdkRoot,
    expected: EXPECTED.path,
    set: (data, raw, paths) => {
      const value = text(ANDROID_CONFIG_KEYS.sdkRoot, raw);
      if (!isAbsolute(value)) invalid(ANDROID_CONFIG_KEYS.sdkRoot, EXPECTED.path);
      return withAndroidConfig(data, paths, { sdkRoot: value });
    },
  },
  {
    key: ANDROID_CONFIG_KEYS.avd,
    expected: EXPECTED.avd,
    set: (data, raw, paths) => {
      const value = raw.trim();
      if (!isValidAvdName(value)) invalid(ANDROID_CONFIG_KEYS.avd, EXPECTED.avd);
      return withAndroidConfig(data, paths, { avd: value });
    },
  },
  {
    key: SANDBOX_CONFIG_KEYS.imageRef,
    expected: EXPECTED.text,
    set: (data, raw) => ({ ...data, [SANDBOX_CONFIG_KEYS.imageRef]: text(SANDBOX_CONFIG_KEYS.imageRef, raw) }),
  },
  {
    key: "url",
    aliases: [LEGACY_URL_KEY],
    expected: EXPECTED.url,
    set: (data, raw) => ({ ...without(data, LEGACY_URL_KEY), url: httpUrl("url", raw) }),
    unset: (data) => without(data, "url", LEGACY_URL_KEY),
  },
  { key: "name", expected: EXPECTED.text, set: (data, raw) => ({ ...data, name: text("name", raw) }) },
  { key: "pairingUrl", expected: EXPECTED.url, set: (data, raw) => ({ ...data, pairingUrl: httpUrl("pairingUrl", raw) }) },
  {
    key: LINK_KEY,
    expected: EXPECTED.link,
    set: (data, raw) => {
      const parsed = inputFromPairingLink(raw.trim());
      if (!parsed.ok) invalid(LINK_KEY, EXPECTED.link);
      return without(withConnection(data, parsed.value), SEALED_TOKEN_KEY);
    },
    unset: (data) => without(withConnection(data, null), SEALED_TOKEN_KEY),
  },
  { key: TOKEN_KEY, expected: EXPECTED.text, readOnly: true },
  { key: SEALED_TOKEN_KEY, expected: EXPECTED.text, readOnly: true },
];

export function allConfigKeyEntries(): readonly ConfigKey[] {
  return CONFIG_KEYS;
}

export function findConfigKey(name: string): ConfigKey | null {
  return CONFIG_KEYS.find((entry) => entry.key === name || entry.aliases?.includes(name)) ?? null;
}

export function knownKeyNames(): string {
  return CONFIG_KEYS.filter((entry) => !entry.readOnly)
    .map((entry) => entry.key)
    .join(", ");
}

const NESTED_SECRET_KEYS = new Set<string>([
  ...REDACTED_KEYS,
  "containersTailscaleKey",
  "containersTailscaleKeySealed",
  "containersCloudflareToken",
  "containersCloudflareTokenSealed",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function redactNested(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactNested);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      NESTED_SECRET_KEYS.has(key) && entry !== undefined && entry !== null && entry !== "" ? REDACTED_VALUE : redactNested(entry),
    ]),
  );
}

export function isSecretKey(key: string): boolean {
  return NESTED_SECRET_KEYS.has(key);
}

export function redactConfig(data: ConfigData): ConfigData {
  return redactNested(data) as ConfigData;
}

export function parseRawValue(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export function setConfigValue(data: ConfigData, name: string, raw: string, paths: PathEnvironment, force: boolean): ConfigData {
  const entry = findConfigKey(name);
  if (entry?.readOnly) throw new UsageError(CLI_LABELS.config.readOnlyKey(entry.key));
  if (entry?.set) return entry.set(data, raw, paths);
  if (!force) throw new UsageError(CLI_LABELS.config.unknownKey(name, knownKeyNames()));
  return { ...data, [name]: parseRawValue(raw) };
}

export function unsetConfigValue(data: ConfigData, name: string, paths: PathEnvironment): ConfigData {
  const entry = findConfigKey(name);
  if (entry?.unset) return entry.unset(data, paths);
  return without(data, entry?.key ?? name, ...(entry?.aliases ?? []));
}

export function configValue(data: ConfigData, name: string): unknown {
  const entry = findConfigKey(name);
  for (const key of [entry?.key ?? name, ...(entry?.aliases ?? [])]) if (key in data) return data[key];
  return undefined;
}
