import type { TesseractClient } from "@tesseract/client";
import {
  DESKTOP_POLICIES,
  DEVICE_VOICE_ID,
  PIPER_VOICE_PREFIX,
  STT_PROFILES,
  type AgentRunMode,
  type ClaudeAccountList,
  type ClaudeAuthStatus,
  type Provider,
  type ProviderSettings,
  type SttProfile,
  type SttStatus,
  type TtsStatus,
} from "@tesseract/protocol";
import { ANDROID_CONFIG_KEYS } from "../../src/core/android";
import { APPEARANCES, LEGACY_URL_KEY, readConfig, SETTINGS_KEYS, settingsFromConfig, updateConfig } from "../../src/core/config";
import { DIRECT_MACHINE_KEY, LOCAL_MACHINE_KEY, MACHINES_KEY, TOKEN_KEY } from "../../src/core/connection";
import type { PathEnvironment } from "../../src/core/paths";
import { SANDBOX_CONFIG_KEYS } from "../../src/core/sandbox";
import { HOST_TAILNET_MODES } from "../../src/shared/contracts/tailnet";
import { CODE_FONTS, INTERFACE_FONTS } from "../../src/shared/fonts";
import { themesFor } from "../../src/shared/themes";
import { configValue, isSecretKey, parseBoolean, setConfigValue, unsetConfigValue } from "../config-keys";
import { REDACTED_VALUE } from "../constants";
import { AGENT_MODE_CYCLE, CLI_PREF_KEYS, DEFAULT_CLI_PREFS, DIFF_LAYOUTS } from "./constants";
import { TUI_LABELS } from "./labels";
import type { CliPrefs, DiffLayout, MachineEntry, SettingItem, SettingOption, SettingSection, TuiConfigSnapshot } from "./types";

const REMOTE_EXACT_KEYS = new Set([
  "defaultProvider",
  "defaultModel",
  "defaultEffort",
  "defaultAccount",
  "claudeToken",
  "sttProfile",
  "geminiModel",
  "geminiApiKey",
  "providerRefresh",
]);

const PROVIDER_KEY_PATTERN = /^provider:([a-z][a-z0-9-]{0,63}):(enabled|binaryPath|homePath|launchArgs)$/;
const CONFIGURED_LABEL = "configured";

export interface RemoteSettingsContext {
  providerSettings: ProviderSettings | null;
  claudeAccounts: ClaudeAccountList | null;
  claudeAuth: ClaudeAuthStatus | null;
  sttStatus: SttStatus | null;
  ttsStatus: TtsStatus | null;
}

function booleanItem(
  section: SettingSection,
  key: string,
  label: string,
  description: string,
  value: boolean,
  remote = false,
): SettingItem {
  return { key, section, label, description, kind: "boolean", value: String(value), ...(remote ? { remote } : {}) };
}

function enumItem(
  section: SettingSection,
  key: string,
  label: string,
  description: string,
  value: string,
  options: readonly SettingOption[],
  remote = false,
): SettingItem {
  return { key, section, label, description, kind: "enum", value, options: [...options], ...(remote ? { remote } : {}) };
}

function textItem(
  section: SettingSection,
  key: string,
  label: string,
  description: string,
  value: string,
  options?: { readOnly?: boolean; remote?: boolean; secret?: boolean },
): SettingItem {
  return {
    key,
    section,
    label,
    description,
    kind: options?.secret ? "secret" : "text",
    value,
    ...(options?.readOnly ? { readOnly: true } : {}),
    ...(options?.remote ? { remote: true } : {}),
  };
}

function numberItem(section: SettingSection, key: string, label: string, description: string, value: number): SettingItem {
  return { key, section, label, description, kind: "number", value: String(value) };
}

function rawString(raw: Record<string, unknown>, key: string): string {
  const value = configValue(raw, key);
  if (isSecretKey(key)) return value === undefined ? "" : REDACTED_VALUE;
  return typeof value === "string" ? value : "";
}

function plainOptions(values: readonly string[]): SettingOption[] {
  return values.map((value) => ({ value, label: value }));
}

function parseLaunchArgs(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error("launchArgs must be a JSON array of strings or space-separated arguments");
    }
    if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "string")) {
      throw new Error("launchArgs must be a JSON array of strings or space-separated arguments");
    }
    return parsed.map((item) => item.trim()).filter(Boolean);
  }
  const tokens: string[] = [];
  for (const match of trimmed.matchAll(/"((?:\\.|[^"\\])*)"|'([^']*)'|(\S+)/g)) {
    if (match[1] !== undefined) tokens.push(match[1].replace(/\\(.)/g, "$1"));
    else if (match[2] !== undefined) tokens.push(match[2]);
    else if (match[3] !== undefined) tokens.push(match[3]);
  }
  return tokens;
}

function snapshotFromRaw(raw: Record<string, unknown>): TuiConfigSnapshot {
  return {
    settings: settingsFromConfig(raw),
    prefs: readCliPrefs(raw),
    raw,
    machines: readMachineEntries(raw),
  };
}

export function readCliPrefs(raw: Record<string, unknown>): CliPrefs {
  const diffLayout = raw[CLI_PREF_KEYS.diffLayout];
  const defaultMode = raw[CLI_PREF_KEYS.defaultMode];
  return {
    diffLayout: DIFF_LAYOUTS.includes(diffLayout as DiffLayout) ? (diffLayout as DiffLayout) : DEFAULT_CLI_PREFS.diffLayout,
    sidebarOpen: typeof raw[CLI_PREF_KEYS.sidebarOpen] === "boolean" ? (raw[CLI_PREF_KEYS.sidebarOpen] as boolean) : DEFAULT_CLI_PREFS.sidebarOpen,
    showThinking:
      typeof raw[CLI_PREF_KEYS.showThinking] === "boolean" ? (raw[CLI_PREF_KEYS.showThinking] as boolean) : DEFAULT_CLI_PREFS.showThinking,
    showTools: typeof raw[CLI_PREF_KEYS.showTools] === "boolean" ? (raw[CLI_PREF_KEYS.showTools] as boolean) : DEFAULT_CLI_PREFS.showTools,
    followNvimPalette:
      typeof raw[CLI_PREF_KEYS.followNvimPalette] === "boolean"
        ? (raw[CLI_PREF_KEYS.followNvimPalette] as boolean)
        : DEFAULT_CLI_PREFS.followNvimPalette,
    defaultMode: AGENT_MODE_CYCLE.includes(defaultMode as AgentRunMode)
      ? (defaultMode as AgentRunMode)
      : DEFAULT_CLI_PREFS.defaultMode,
    nvimTheme: typeof raw[CLI_PREF_KEYS.nvimTheme] === "boolean" ? (raw[CLI_PREF_KEYS.nvimTheme] as boolean) : DEFAULT_CLI_PREFS.nvimTheme,
    terminalTheme:
      typeof raw[CLI_PREF_KEYS.terminalTheme] === "boolean" ? (raw[CLI_PREF_KEYS.terminalTheme] as boolean) : DEFAULT_CLI_PREFS.terminalTheme,
  };
}

export function readMachineEntries(raw: Record<string, unknown>): MachineEntry[] {
  const activeUrl =
    typeof raw.url === "string" && raw.url.trim()
      ? raw.url.trim()
      : typeof raw[LEGACY_URL_KEY] === "string" && (raw[LEGACY_URL_KEY] as string).trim()
        ? (raw[LEGACY_URL_KEY] as string).trim()
        : null;
  const list = raw[MACHINES_KEY];
  if (!Array.isArray(list)) return [];
  return list
    .filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null && typeof entry.url === "string")
    .map((entry) => {
      const url = (entry.url as string).trim();
      const name = typeof entry.name === "string" && entry.name.trim() ? entry.name.trim() : null;
      const token = typeof entry[TOKEN_KEY] === "string" ? (entry[TOKEN_KEY] as string) : "";
      return {
        url,
        name,
        token,
        ...(entry[DIRECT_MACHINE_KEY] === true ? { direct: true } : {}),
        ...(entry[LOCAL_MACHINE_KEY] === true ? { local: true } : {}),
        ...(activeUrl === url ? { active: true } : {}),
      };
    });
}

export async function loadTuiConfig(configFile: string): Promise<TuiConfigSnapshot> {
  return snapshotFromRaw(await readConfig(configFile));
}

export async function saveConfigKey(
  configFile: string,
  paths: PathEnvironment,
  key: string,
  rawValue: string,
): Promise<TuiConfigSnapshot> {
  const raw = await updateConfig(configFile, (data) => setConfigValue(data, key, rawValue, paths, false));
  return snapshotFromRaw(raw);
}

export async function unsetConfigKey(configFile: string, paths: PathEnvironment, key: string): Promise<TuiConfigSnapshot> {
  const raw = await updateConfig(configFile, (data) => unsetConfigValue(data, key, paths));
  return snapshotFromRaw(raw);
}

export function isRemoteSettingKey(key: string): boolean {
  return REMOTE_EXACT_KEYS.has(key) || PROVIDER_KEY_PATTERN.test(key);
}

export async function applyRemoteSetting(client: TesseractClient, key: string, value: string): Promise<void> {
  const trimmed = value.trim();
  if (key === "defaultProvider") {
    if (!trimmed) throw new Error("Provider id cannot be empty");
    const current = (await client.providers()).defaultSelection;
    const same = current.providerId === trimmed;
    await client.setDefaultProvider({
      providerId: trimmed,
      model: same ? current.model : null,
      effort: same ? current.effort : null,
    });
    return;
  }
  if (key === "defaultModel") {
    const current = (await client.providers()).defaultSelection;
    await client.setDefaultProvider({ ...current, model: !trimmed || trimmed === "default" ? null : trimmed });
    return;
  }
  if (key === "defaultEffort") {
    const current = (await client.providers()).defaultSelection;
    await client.setDefaultProvider({ ...current, effort: !trimmed || trimmed === "default" ? null : trimmed });
    return;
  }
  if (key === "defaultAccount") {
    if (!trimmed) throw new Error("Account id cannot be empty");
    await client.setDefaultClaudeAccount({ accountId: trimmed });
    return;
  }
  if (key === "claudeToken") {
    if (!trimmed || trimmed === "clear") await client.clearClaudeToken();
    else await client.setClaudeToken({ token: trimmed });
    return;
  }
  if (key === "sttProfile") {
    const normalized = trimmed.toLowerCase();
    if (!(STT_PROFILES as readonly string[]).includes(normalized)) {
      throw new Error(`Invalid STT profile: ${trimmed}`);
    }
    await client.updateStt({ profile: normalized as SttProfile });
    return;
  }
  if (key === "geminiModel") {
    await client.updateStt({ geminiModel: !trimmed || trimmed === "default" ? null : trimmed });
    return;
  }
  if (key === "geminiApiKey") {
    await client.updateStt({ geminiApiKey: !trimmed || trimmed === "clear" ? null : trimmed });
    return;
  }
  if (key === "providerRefresh") {
    await client.refreshProviders(trimmed ? { id: trimmed } : {});
    return;
  }
  const match = PROVIDER_KEY_PATTERN.exec(key);
  if (match) {
    const [, id = "", field = ""] = match;
    if (field === "enabled") {
      await client.updateProvider(id, { enabled: parseBoolean(key, value) });
      return;
    }
    if (field === "binaryPath") {
      await client.updateProvider(id, { config: { binaryPath: trimmed || null } });
      return;
    }
    if (field === "homePath") {
      await client.updateProvider(id, { config: { homePath: trimmed || null } });
      return;
    }
    if (field === "launchArgs") {
      await client.updateProvider(id, { config: { launchArgs: parseLaunchArgs(value) } });
      return;
    }
  }
  throw new Error(`Unknown remote setting: ${key}`);
}

function providerItems(providerSettings: ProviderSettings | null): SettingItem[] {
  const selection = providerSettings?.defaultSelection;
  const providers: readonly Provider[] = providerSettings?.providers ?? [];
  const providerOptions: SettingOption[] = providers.map((provider) => ({ value: provider.id, label: `${provider.name} (${provider.state})` }));
  const activeProvider = providers.find((provider) => provider.id === selection?.providerId);
  const modelOptions: SettingOption[] = [
    { value: "default", label: "default" },
    ...(activeProvider?.models.filter((model) => !model.hidden).map((model) => ({ value: model.id, label: model.label })) ?? []),
  ];
  const selectedModel = activeProvider?.models.find((model) => model.id === selection?.model);
  const effortValues = selectedModel?.efforts.length ? selectedModel.efforts : (activeProvider?.defaultEfforts ?? []);
  const effortOptions: SettingOption[] = [{ value: "default", label: "default" }, ...plainOptions(effortValues)];

  const items: SettingItem[] = [
    providerOptions.length
      ? enumItem("providers", "defaultProvider", "Default provider", "Agent provider for new chats", selection?.providerId ?? "", providerOptions, true)
      : textItem("providers", "defaultProvider", "Default provider", "Agent provider for new chats", selection?.providerId ?? "", { remote: true }),
    modelOptions.length > 1
      ? enumItem("providers", "defaultModel", "Default model", "Model for new chats (or default)", selection?.model ?? "default", modelOptions, true)
      : textItem("providers", "defaultModel", "Default model", "Model for new chats (or default)", selection?.model ?? "", { remote: true }),
    effortOptions.length > 1
      ? enumItem("providers", "defaultEffort", "Default effort", "Reasoning effort for new chats", selection?.effort ?? "default", effortOptions, true)
      : textItem("providers", "defaultEffort", "Default effort", "Reasoning effort for new chats", selection?.effort ?? "", { remote: true }),
    {
      key: "providerRefresh",
      section: "providers",
      label: "Refresh providers",
      description: "Re-check installed CLIs and sign-in status",
      kind: "action",
      value: "run",
      remote: true,
    },
  ];

  for (const provider of providers) {
    items.push(
      booleanItem("providers", `provider:${provider.id}:enabled`, `${provider.name} enabled`, `${provider.agent} · ${provider.state}`, provider.enabled, true),
      textItem("providers", `provider:${provider.id}:binaryPath`, `${provider.name} binary`, "CLI binary path (empty for auto)", provider.config.binaryPath ?? "", { remote: true }),
      textItem("providers", `provider:${provider.id}:homePath`, `${provider.name} home`, "Config dir override (empty for default)", provider.config.homePath ?? "", { remote: true }),
      textItem("providers", `provider:${provider.id}:launchArgs`, `${provider.name} args`, "Extra launch arguments", provider.config.launchArgs.join(" "), { remote: true }),
    );
  }
  return items;
}

function accountItems(remote: RemoteSettingsContext, incognito: boolean): SettingItem[] {
  const accounts = remote.claudeAccounts?.accounts ?? [];
  const accountOptions: SettingOption[] = accounts.map((account) => ({
    value: account.id,
    label: [
      account.id,
      account.subscriptionType ?? "",
      !incognito && account.account?.email ? account.account.email : "",
      account.loggedIn ? "" : "signed out",
    ]
      .filter(Boolean)
      .join(" · "),
  }));
  const hasToken = accounts.some((account) => account.kind === "token" && account.loggedIn) || Boolean(remote.claudeAuth?.sources.oauthToken);
  const items: SettingItem[] = [
    accountOptions.length
      ? enumItem(
          "accounts",
          "defaultAccount",
          "Default account",
          "Claude account used for new chats",
          remote.claudeAccounts?.defaultAccountId ?? "",
          accountOptions,
          true,
        )
      : textItem("accounts", "defaultAccount", "Default account", "Claude account used for new chats", remote.claudeAccounts?.defaultAccountId ?? "", { remote: true }),
    textItem(
      "accounts",
      "claudeToken",
      "Claude OAuth token",
      "Long-lived token from claude setup-token (empty clears)",
      hasToken ? CONFIGURED_LABEL : "",
      { remote: true, secret: true },
    ),
  ];
  if (remote.claudeAuth) {
    const authSummary = [
      remote.claudeAuth.loggedIn ? "logged in" : "signed out",
      remote.claudeAuth.method,
      remote.claudeAuth.subscriptionType ?? "",
    ]
      .filter(Boolean)
      .join(" · ");
    items.push(
      textItem("accounts", "claudeAuthStatus", "Auth status", remote.claudeAuth.available ? "Claude CLI available" : "Claude CLI missing", authSummary, {
        readOnly: true,
        remote: true,
      }),
    );
  }
  return items;
}

function voiceItems(snapshot: TuiConfigSnapshot, remote: RemoteSettingsContext): SettingItem[] {
  const { settings } = snapshot;
  const installedVoices = remote.ttsStatus?.voices.filter((voice) => voice.installed) ?? [];
  const voiceOptions: SettingOption[] = [
    { value: "", label: "auto" },
    { value: DEVICE_VOICE_ID, label: DEVICE_VOICE_ID },
    ...installedVoices.map((voice) => ({ value: `${PIPER_VOICE_PREFIX}${voice.id}`, label: `${voice.name} (${voice.accent})` })),
  ];
  const items: SettingItem[] = [
    enumItem("voice", "sttProfile", "STT profile", "Speech-to-text resource profile", remote.sttStatus?.profile ?? "off", plainOptions(STT_PROFILES), true),
    textItem("voice", "geminiModel", "Gemini model", "Model for Gemini voice transcription (default resets)", remote.sttStatus?.gemini.model ?? "", { remote: true }),
    textItem(
      "voice",
      "geminiApiKey",
      "Gemini API key",
      "API key for Gemini transcription (empty clears)",
      remote.sttStatus?.gemini.configured ? CONFIGURED_LABEL : "",
      { remote: true, secret: true },
    ),
    numberItem("voice", SETTINGS_KEYS.readAloudRate, "Read-aloud rate", "Speaking speed (0.5 - 2.5)", settings.readAloudRate),
    installedVoices.length > 0
      ? enumItem("voice", SETTINGS_KEYS.readAloudVoice, "Read-aloud voice", "Preferred TTS voice", settings.readAloudVoice, voiceOptions)
      : textItem("voice", SETTINGS_KEYS.readAloudVoice, "Read-aloud voice", "Preferred TTS voice (empty for auto)", settings.readAloudVoice),
  ];
  if (remote.ttsStatus) {
    const summary = remote.ttsStatus.supported
      ? `${installedVoices.length}/${remote.ttsStatus.voices.length} installed`
      : "unsupported";
    items.push(textItem("voice", "ttsStatus", "TTS voices", "Piper voice engine on controller", summary, { readOnly: true, remote: true }));
  }
  return items;
}

function machineItems(snapshot: TuiConfigSnapshot): SettingItem[] {
  const { raw, machines } = snapshot;
  const items: SettingItem[] = [
    textItem("machines", "url", "Active URL", "Controller URL in config.json", rawString(raw, "url")),
    textItem("machines", "name", "Active name", "Display name for active controller", rawString(raw, "name")),
    textItem("machines", "pairingUrl", "Pairing URL", "Advertised phone pairing URL", rawString(raw, "pairingUrl")),
    textItem("machines", "link", "Pairing link", "Paste a tesseract:// link to replace active connection", "", { secret: true }),
  ];
  for (const machine of machines) {
    const tags = [
      machine.direct ? "direct" : machine.local ? "local" : "remote",
      machine.active ? "active" : "",
      machine.token ? "" : "sealed",
    ].filter(Boolean);
    items.push(
      textItem(
        "machines",
        `machine:${machine.url}`,
        machine.name ?? machine.url,
        tags.join(" · "),
        machine.url,
        { readOnly: !machine.token },
      ),
    );
  }
  return items;
}

export function buildSettingItems(snapshot: TuiConfigSnapshot, remote: RemoteSettingsContext): SettingItem[] {
  const { settings, prefs, raw } = snapshot;
  const darkThemes = themesFor("dark").map((theme) => ({ value: theme.id, label: theme.name }));
  const lightThemes = themesFor("light").map((theme) => ({ value: theme.id, label: theme.name }));
  const interfaceFonts = INTERFACE_FONTS.map((font) => ({ value: font.id, label: font.name }));
  const codeFonts = CODE_FONTS.map((font) => ({ value: font.id, label: font.name }));

  return [
    enumItem("appearance", SETTINGS_KEYS.appearance, "Appearance", "Color mode preference", settings.appearance, plainOptions(APPEARANCES)),
    enumItem("appearance", SETTINGS_KEYS.darkTheme, "Dark theme", "Theme used in dark mode", settings.darkTheme, darkThemes),
    enumItem("appearance", SETTINGS_KEYS.lightTheme, "Light theme", "Theme used in light mode", settings.lightTheme, lightThemes),
    booleanItem("appearance", CLI_PREF_KEYS.terminalTheme, "Use terminal theme", "Keep the terminal's own background and colors (Neovim theme wins)", prefs.terminalTheme),
    booleanItem("appearance", CLI_PREF_KEYS.nvimTheme, "Use Neovim theme", "Match active Neovim colorscheme", prefs.nvimTheme),
    booleanItem("appearance", CLI_PREF_KEYS.followNvimPalette, "Follow Neovim palette", "Watch palette file for live updates", prefs.followNvimPalette),
    enumItem("appearance", SETTINGS_KEYS.interfaceFont, "Interface font", "Desktop UI font family", settings.interfaceFont, interfaceFonts),
    enumItem("appearance", SETTINGS_KEYS.codeFont, "Code font", "Monospace font family", settings.codeFont, codeFonts),
    numberItem("appearance", SETTINGS_KEYS.zoom, "Zoom", "Main window zoom (0.67 - 2)", settings.zoom),
    textItem("appearance", SETTINGS_KEYS.windowZoom, "Window zoom", "Per-window zoom JSON", JSON.stringify(settings.windowZoom)),
    numberItem("appearance", SETTINGS_KEYS.sidebarWidth, "Sidebar width", "Desktop sidebar width in pixels", settings.sidebarWidth),
    booleanItem("appearance", SETTINGS_KEYS.sidebarHidden, "Hide sidebar", "Hide desktop sidebar by default", settings.sidebarHidden),
    booleanItem("appearance", SETTINGS_KEYS.incognito, "Incognito", "Hide project names, paths and emails on screen", settings.incognito),

    enumItem("chat", CLI_PREF_KEYS.defaultMode, "Default mode", "Initial agent permission mode", prefs.defaultMode, plainOptions(AGENT_MODE_CYCLE)),
    enumItem("chat", CLI_PREF_KEYS.diffLayout, "Diff layout", "Default diff view layout", prefs.diffLayout, plainOptions(DIFF_LAYOUTS)),
    booleanItem("chat", CLI_PREF_KEYS.sidebarOpen, "CLI sidebar", "Show right sidebar on launch", prefs.sidebarOpen),
    booleanItem("chat", CLI_PREF_KEYS.showThinking, "Show thinking", "Expand thinking blocks by default", prefs.showThinking),
    booleanItem("chat", CLI_PREF_KEYS.showTools, "Show tools", "Display tool call details by default", prefs.showTools),
    booleanItem("chat", SETTINGS_KEYS.claudeChatTitles, "Claude chat titles", "Generate short titles with Haiku", settings.claudeChatTitles),

    booleanItem("keybindings", SETTINGS_KEYS.vimMode, "Vim mode", "Enable Vim keys in composer and inputs", settings.vimMode),
    textItem("keybindings", SETTINGS_KEYS.vimEscape, "Vim escape sequence", "Quick insert-to-normal escape (empty disables)", settings.vimEscape),
    textItem("keybindings", SETTINGS_KEYS.keyPrefix, "Key prefix", "Tmux-style prefix stroke (empty disables)", settings.keyPrefix),
    textItem("keybindings", SETTINGS_KEYS.keyLeader, "Key leader", "Leader key stroke", settings.keyLeader),
    textItem("keybindings", SETTINGS_KEYS.keybindings, "Keybindings JSON", "Custom keybinding overrides", JSON.stringify(settings.keybindings)),

    ...providerItems(remote.providerSettings),
    ...accountItems(remote, settings.incognito),
    ...voiceItems(snapshot, remote),

    booleanItem("system", SETTINGS_KEYS.hostShellAutostart, "Host shell autostart", "Start host shell daemon automatically", settings.hostShellAutostart),
    booleanItem("system", SETTINGS_KEYS.hostShellIos, "Host shell iOS", "Enable iOS Simulator support on macOS", settings.hostShellIos),
    enumItem("system", SETTINGS_KEYS.hostTailnet, "Host tailnet", "Embedded tailnet mode", settings.hostTailnet, plainOptions(HOST_TAILNET_MODES)),
    booleanItem("system", SETTINGS_KEYS.sandboxAutostart, "Sandbox autostart", "Start local sandbox automatically", settings.sandboxAutostart),
    textItem("system", SETTINGS_KEYS.features, "Features", "Comma-separated optional features (sandbox)", settings.features),
    enumItem("system", SETTINGS_KEYS.remoteDesktopPolicy, "Remote desktop policy", "Phone access to computer screens", settings.remoteDesktopPolicy, plainOptions(DESKTOP_POLICIES)),
    textItem("system", SETTINGS_KEYS.apnsKeyFile, "APNs key file", "Path to AuthKey .p8 file (empty disables)", settings.apnsKeyFile),
    textItem("system", SETTINGS_KEYS.apnsTeamId, "APNs team ID", "Apple team ID (empty disables)", settings.apnsTeamId),
    textItem("system", ANDROID_CONFIG_KEYS.sdkRoot, "Android SDK root", "Absolute path to Android SDK", rawString(raw, ANDROID_CONFIG_KEYS.sdkRoot)),
    textItem("system", ANDROID_CONFIG_KEYS.avd, "Android AVD", "Default emulator AVD name", rawString(raw, ANDROID_CONFIG_KEYS.avd)),
    textItem("system", SANDBOX_CONFIG_KEYS.imageRef, "Sandbox image", "Container image reference override", rawString(raw, SANDBOX_CONFIG_KEYS.imageRef)),

    ...machineItems(snapshot),
  ];
}

export function settingItemsForSection(items: readonly SettingItem[], section: SettingSection): SettingItem[] {
  return items.filter((item) => item.section === section);
}

export function defaultSectionEmptyLabel(): string {
  return TUI_LABELS.overlays.emptyFilter;
}
