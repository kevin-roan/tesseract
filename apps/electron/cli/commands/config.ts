import { TesseractClient } from "@tesseract/client";
import { STT_PROFILES, type SttProfile } from "@tesseract/protocol";
import { DEFAULT_SETTINGS, readConfig, SETTINGS_KEYS, updateConfig } from "../../src/core/config";
import { inputFromPairingLink, storeConnection, storeMachine } from "../../src/core/connection";
import { resolveConnection } from "../../src/core/syncback";
import { IpcError } from "../../src/shared/ipc-types";
import { allConfigKeyEntries, configValue, isSecretKey, redactConfig, setConfigValue, unsetConfigValue } from "../config-keys";
import { REDACTED_VALUE } from "../constants";
import { readStdinSecret } from "../containers-service";
import { formatBytes, formatPercent, keyValues, table } from "../format";
import { emit, guarded, usageError } from "../io";
import { CLI_LABELS } from "../labels";
import { CLI_PREF_KEYS, DEFAULT_CLI_PREFS } from "../tui/constants";
import { readMachineEntries } from "../tui/settings";
import { defineCommand, EXIT, type CliContext } from "../types";

const LABELS = CLI_LABELS.config;

const GEMINI_MODEL_KEY = "geminiModel";
const GEMINI_API_KEY = "geminiApiKey";
const STT_PROFILE_KEY = "sttProfile";
const DEFAULT_ACCOUNT_KEY = "defaultAccount";
const DEFAULT_PROVIDER_KEY = "defaultProvider";
const DEFAULT_MODEL_KEY = "defaultModel";
const DEFAULT_EFFORT_KEY = "defaultEffort";

export function formatValue(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return JSON.stringify(value, null, 2).split("\n");
}

function formatCompact(value: unknown): string {
  if (value === undefined || value === null) return LABELS.none;
  if (typeof value === "string") return value === "" ? '""' : value;
  return JSON.stringify(value);
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

async function controllerClient(context: CliContext): Promise<TesseractClient | null> {
  const config = await resolveConnection({ env: context.env, configFile: context.runtime.configFile }, context.io);
  return config ? new TesseractClient({ baseUrl: config.apiUrl, token: config.token }) : null;
}

function parseSttProfile(raw: string): SttProfile {
  const value = raw.trim().toLowerCase();
  if (!(STT_PROFILES as readonly string[]).includes(value)) {
    usageError(LABELS.invalid(STT_PROFILE_KEY, LABELS.expected.sttProfile(STT_PROFILES.join(", "))));
  }
  return value as SttProfile;
}

async function setGeminiModel(context: CliContext, model: string | null): Promise<number> {
  const client = await controllerClient(context);
  if (!client) return EXIT.error;
  const status = await client.updateStt({ geminiModel: model }, { signal: context.signal });
  emit(context, { ok: true, key: GEMINI_MODEL_KEY, value: status.gemini.model }, () => [LABELS.geminiModelSaved(status.gemini.model)]);
  return EXIT.ok;
}

async function setGeminiApiKey(context: CliContext, key: string | null): Promise<number> {
  const client = await controllerClient(context);
  if (!client) return EXIT.error;
  await client.updateStt({ geminiApiKey: key }, { signal: context.signal });
  emit(context, { ok: true, key: GEMINI_API_KEY, configured: key !== null }, () => [
    key === null ? LABELS.geminiKeyRemoved : LABELS.geminiKeySaved,
  ]);
  return EXIT.ok;
}

async function setSttProfile(context: CliContext, profile: SttProfile): Promise<number> {
  const client = await controllerClient(context);
  if (!client) return EXIT.error;
  const status = await client.updateStt({ profile }, { signal: context.signal });
  emit(context, { ok: true, key: STT_PROFILE_KEY, value: status.profile }, () => [LABELS.sttProfileSaved(status.profile)]);
  return EXIT.ok;
}

async function setDefaultAccount(context: CliContext, accountId: string): Promise<number> {
  const client = await controllerClient(context);
  if (!client) return EXIT.error;
  const list = await client.setDefaultClaudeAccount({ accountId }, { signal: context.signal });
  emit(context, { ok: true, key: DEFAULT_ACCOUNT_KEY, value: list.defaultAccountId }, () => [
    LABELS.accountDefaultSaved(list.defaultAccountId),
  ]);
  return EXIT.ok;
}

async function updateDefaultSelection(
  context: CliContext,
  patch: { providerId?: string; model?: string | null; effort?: string | null },
  key: string,
): Promise<number> {
  const client = await controllerClient(context);
  if (!client) return EXIT.error;
  const current = (await client.providers({ signal: context.signal })).defaultSelection;
  const providerId = patch.providerId ?? current.providerId;
  const providerChanged = patch.providerId !== undefined && patch.providerId !== current.providerId;
  const model = patch.model !== undefined ? patch.model : providerChanged ? null : current.model;
  const effort = patch.effort !== undefined ? patch.effort : providerChanged ? null : current.effort;
  const next = await client.setDefaultProvider({ providerId, model, effort }, { signal: context.signal });
  const selected = next.defaultSelection;
  const value =
    key === DEFAULT_PROVIDER_KEY
      ? selected.providerId
      : key === DEFAULT_MODEL_KEY
        ? (selected.model ?? LABELS.defaultValue)
        : (selected.effort ?? LABELS.defaultValue);
  emit(context, { ok: true, key, value, defaultSelection: selected }, () => [
    LABELS.providerDefaultSaved(selected.providerId, selected.model, selected.effort),
  ]);
  return EXIT.ok;
}

async function getRemoteKey(context: CliContext, key: string): Promise<boolean> {
  if (key === GEMINI_MODEL_KEY) {
    const client = await controllerClient(context);
    if (!client) return false;
    emit(context, (await client.stt({ signal: context.signal })).gemini.model, formatValue);
    return true;
  }
  if (key === GEMINI_API_KEY) {
    const client = await controllerClient(context);
    if (!client) return false;
    const configured = (await client.stt({ signal: context.signal })).gemini.configured;
    emit(context, configured ? LABELS.configured : LABELS.unset, formatValue);
    return true;
  }
  if (key === STT_PROFILE_KEY) {
    const client = await controllerClient(context);
    if (!client) return false;
    emit(context, (await client.stt({ signal: context.signal })).profile, formatValue);
    return true;
  }
  if (key === DEFAULT_ACCOUNT_KEY) {
    const client = await controllerClient(context);
    if (!client) return false;
    emit(context, (await client.claudeAccounts({ signal: context.signal })).defaultAccountId, formatValue);
    return true;
  }
  if (key === DEFAULT_PROVIDER_KEY || key === DEFAULT_MODEL_KEY || key === DEFAULT_EFFORT_KEY) {
    const client = await controllerClient(context);
    if (!client) return false;
    const selected = (await client.providers({ signal: context.signal })).defaultSelection;
    const value =
      key === DEFAULT_PROVIDER_KEY
        ? selected.providerId
        : key === DEFAULT_MODEL_KEY
          ? (selected.model ?? LABELS.defaultValue)
          : (selected.effort ?? LABELS.defaultValue);
    emit(context, value, formatValue);
    return true;
  }
  return false;
}

async function get(context: CliContext): Promise<number> {
  const data = await readConfig(context.runtime.configFile);
  const reveal = context.flags.has("reveal");
  const key = context.args[1];
  if (!key) {
    emit(context, reveal ? data : redactConfig(data), formatValue);
    return EXIT.ok;
  }
  if (
    key === GEMINI_MODEL_KEY ||
    key === GEMINI_API_KEY ||
    key === STT_PROFILE_KEY ||
    key === DEFAULT_ACCOUNT_KEY ||
    key === DEFAULT_PROVIDER_KEY ||
    key === DEFAULT_MODEL_KEY ||
    key === DEFAULT_EFFORT_KEY
  ) {
    return (await getRemoteKey(context, key)) ? EXIT.ok : EXIT.error;
  }
  const value = configValue(data, key);
  if (value === undefined) throw new IpcError("not_found", LABELS.missingKey(key));
  emit(context, isSecretKey(key) && !reveal ? REDACTED_VALUE : value, formatValue);
  return EXIT.ok;
}

const DEFAULT_KEY_VALUES: Readonly<Record<string, unknown>> = {
  ...Object.fromEntries(
    (Object.entries(SETTINGS_KEYS) as Array<[keyof typeof DEFAULT_SETTINGS, string]>).map(([field, key]) => [
      key,
      DEFAULT_SETTINGS[field],
    ]),
  ),
  ...Object.fromEntries(
    (Object.entries(CLI_PREF_KEYS) as Array<[keyof typeof DEFAULT_CLI_PREFS, string]>).map(([field, key]) => [
      key,
      DEFAULT_CLI_PREFS[field],
    ]),
  ),
};

async function list(context: CliContext): Promise<number> {
  const data = await readConfig(context.runtime.configFile);
  const reveal = context.flags.has("reveal");
  const entries = allConfigKeyEntries().map((entry) => {
    const raw = configValue(data, entry.key);
    const present = raw !== undefined;
    const hasDefault = entry.key in DEFAULT_KEY_VALUES;
    const secret = isSecretKey(entry.key);
    const value = present && secret && !reveal ? REDACTED_VALUE : present ? raw : hasDefault ? DEFAULT_KEY_VALUES[entry.key] : null;
    const state = entry.readOnly
      ? LABELS.stateReadOnly
      : secret && present && !reveal
        ? LABELS.stateRedacted
        : present
          ? LABELS.stateSet
          : hasDefault
            ? LABELS.stateDefault
            : LABELS.stateUnset;
    return { key: entry.key, value, state, expected: entry.expected };
  });
  emit(context, entries, (rows) =>
    table([LABELS.listHeader, ...rows.map((row) => [row.key, formatCompact(row.value), row.state])]),
  );
  return EXIT.ok;
}

async function set(context: CliContext): Promise<number> {
  const [, key, raw] = context.args;
  if (!key) usageError(CLI_LABELS.missingArgument("config set", "<key>"));
  if (raw === undefined) usageError(CLI_LABELS.missingArgument("config set", "<value>"));
  if (key === GEMINI_MODEL_KEY) {
    const model = raw.trim();
    if (!model) usageError(LABELS.invalid(key, LABELS.expected.text));
    return setGeminiModel(context, model === "default" ? null : model);
  }
  if (key === GEMINI_API_KEY) {
    const apiKey = raw.trim();
    if (!apiKey) usageError(LABELS.invalid(key, LABELS.expected.text));
    return setGeminiApiKey(context, apiKey);
  }
  if (key === STT_PROFILE_KEY) return setSttProfile(context, parseSttProfile(raw));
  if (key === DEFAULT_ACCOUNT_KEY) {
    const accountId = raw.trim();
    if (!accountId) usageError(LABELS.invalid(key, LABELS.expected.text));
    return setDefaultAccount(context, accountId);
  }
  if (key === DEFAULT_PROVIDER_KEY) {
    const providerId = raw.trim();
    if (!providerId) usageError(LABELS.invalid(key, LABELS.expected.text));
    return updateDefaultSelection(context, { providerId }, key);
  }
  if (key === DEFAULT_MODEL_KEY) {
    const model = raw.trim();
    if (!model) usageError(LABELS.invalid(key, LABELS.expected.text));
    return updateDefaultSelection(context, { model: model === "default" ? null : model }, key);
  }
  if (key === DEFAULT_EFFORT_KEY) {
    const effort = raw.trim();
    if (!effort) usageError(LABELS.invalid(key, LABELS.expected.text));
    return updateDefaultSelection(context, { effort: effort === "default" ? null : effort }, key);
  }
  const force = context.flags.has("force");
  await updateConfig(context.runtime.configFile, (data) => setConfigValue(data, key, raw, context.runtime.paths, force));
  emit(context, { ok: true, key }, () => [LABELS.saved(key)]);
  return EXIT.ok;
}

async function unset(context: CliContext): Promise<number> {
  const key = context.args[1];
  if (!key) usageError(CLI_LABELS.missingArgument("config unset", "<key>"));
  if (key === GEMINI_MODEL_KEY) return setGeminiModel(context, null);
  if (key === GEMINI_API_KEY) return setGeminiApiKey(context, null);
  if (key === STT_PROFILE_KEY) return setSttProfile(context, "off");
  if (key === DEFAULT_MODEL_KEY) return updateDefaultSelection(context, { model: null }, key);
  if (key === DEFAULT_EFFORT_KEY) return updateDefaultSelection(context, { effort: null }, key);
  if (key === DEFAULT_ACCOUNT_KEY || key === DEFAULT_PROVIDER_KEY) usageError(LABELS.cannotUnset(key));
  await updateConfig(context.runtime.configFile, (data) => unsetConfigValue(data, key, context.runtime.paths));
  emit(context, { ok: true, key }, () => [LABELS.removed(key)]);
  return EXIT.ok;
}

async function path(context: CliContext): Promise<number> {
  emit(context, { path: context.runtime.configFile }, (value) => [value.path]);
  return EXIT.ok;
}

async function providers(context: CliContext): Promise<number> {
  const action = context.args[1] ?? "list";
  const client = await controllerClient(context);
  if (!client) return EXIT.error;
  if (action === "list") {
    const settings = await client.providers({ signal: context.signal });
    emit(context, settings, (value) =>
      value.providers.length
        ? table([
            LABELS.providersHeader,
            ...value.providers.map((provider) => [
              provider.id,
              provider.agent,
              provider.state,
              provider.enabled ? LABELS.yes : LABELS.no,
              provider.id === value.defaultSelection.providerId ? "*" : LABELS.none,
              provider.version ?? LABELS.none,
              provider.resolvedPath ?? LABELS.none,
            ]),
          ])
        : [LABELS.noProviders],
    );
    return EXIT.ok;
  }
  if (action === "default") {
    const providerId = context.args[2]?.trim();
    if (!providerId) usageError(CLI_LABELS.missingArgument("config providers default", LABELS.providerIdArg));
    const modelArg = context.args[3]?.trim();
    const effortArg = context.args[4]?.trim();
    const model = modelArg && modelArg !== "default" ? modelArg : null;
    const effort = effortArg && effortArg !== "default" ? effortArg : null;
    const next = await client.setDefaultProvider({ providerId, model, effort }, { signal: context.signal });
    const selected = next.defaultSelection;
    emit(context, next, () => [LABELS.providerDefaultSaved(selected.providerId, selected.model, selected.effort)]);
    return EXIT.ok;
  }
  if (action === "enable" || action === "disable") {
    const id = context.args[2]?.trim();
    if (!id) usageError(CLI_LABELS.missingArgument(`config providers ${action}`, LABELS.providerIdArg));
    const enabled = action === "enable";
    const next = await client.updateProvider(id, { enabled }, { signal: context.signal });
    emit(context, next, () => [LABELS.providerUpdated(id, enabled)]);
    return EXIT.ok;
  }
  if (action === "refresh") {
    const id = context.args[2]?.trim();
    const next = await client.refreshProviders(id ? { id } : {}, { signal: context.signal });
    emit(context, next, () => [LABELS.providerRefreshed(id)]);
    return EXIT.ok;
  }
  usageError(CLI_LABELS.unknownSubcommand("config providers", action));
}

function formatLimit(limit: { utilization: number; resetsAt: string | null } | null): string {
  return limit ? `${Math.round(limit.utilization)}%` : LABELS.none;
}

async function accounts(context: CliContext): Promise<number> {
  const action = context.args[1] ?? "list";
  const client = await controllerClient(context);
  if (!client) return EXIT.error;
  if (action === "list") {
    const list = await client.claudeAccounts({ signal: context.signal });
    emit(context, list, (value) =>
      value.accounts.length
        ? table([
            LABELS.accountsHeader,
            ...value.accounts.map((account) => [
              account.id,
              account.kind,
              account.loggedIn ? LABELS.yes : LABELS.no,
              account.id === value.defaultAccountId ? "*" : LABELS.none,
              account.subscriptionType ?? LABELS.none,
              account.configDir,
            ]),
          ])
        : [LABELS.noAccounts],
    );
    return EXIT.ok;
  }
  if (action === "default") {
    const accountId = context.args[2]?.trim();
    if (!accountId) usageError(CLI_LABELS.missingArgument("config accounts default", LABELS.accountIdArg));
    const next = await client.setDefaultClaudeAccount({ accountId }, { signal: context.signal });
    emit(context, next, () => [LABELS.accountDefaultSaved(next.defaultAccountId)]);
    return EXIT.ok;
  }
  if (action === "limits") {
    const limits = await client.claudeLimits({ signal: context.signal });
    emit(context, limits, (value) =>
      value.accounts.length
        ? table([
            LABELS.limitsHeader,
            ...value.accounts.map((account) => [
              account.accountId,
              formatLimit(account.session),
              formatLimit(account.weekly),
              formatLimit(account.weeklyOpus),
              formatLimit(account.weeklySonnet),
              account.error ?? LABELS.none,
            ]),
          ])
        : [LABELS.noAccounts],
    );
    return EXIT.ok;
  }
  if (action === "auth") {
    const auth = await client.claudeAuth({ signal: context.signal });
    emit(context, auth, (value) =>
      keyValues([
        ["Available", value.available ? LABELS.yes : LABELS.no],
        ["Logged in", value.loggedIn ? LABELS.yes : LABELS.no],
        ["Method", value.method],
        ["Plan", value.subscriptionType ?? LABELS.none],
        ["Config dir", value.configDir],
      ]),
    );
    return EXIT.ok;
  }
  usageError(CLI_LABELS.unknownSubcommand("config accounts", action));
}

async function stt(context: CliContext): Promise<number> {
  const action = context.args[1] ?? "status";
  if (action === "status") {
    const client = await controllerClient(context);
    if (!client) return EXIT.error;
    const status = await client.stt({ signal: context.signal });
    emit(context, status, (value) =>
      keyValues([
        [LABELS.sttRows.profile, value.profile],
        [LABELS.sttRows.engine, value.engine ?? LABELS.none],
        [LABELS.sttRows.ready, value.ready ? LABELS.yes : LABELS.no],
        ...(value.reason ? [[LABELS.sttRows.reason, value.reason] as const] : []),
        [LABELS.sttRows.model, value.model ?? LABELS.none],
        [LABELS.sttRows.cpus, String(value.cpus)],
        [LABELS.sttRows.busy, value.busy ? LABELS.yes : LABELS.no],
        [LABELS.sttRows.queued, String(value.queued)],
        [LABELS.sttRows.geminiKey, value.gemini.configured ? LABELS.configured : LABELS.unset],
        [LABELS.sttRows.geminiModel, value.gemini.model],
      ]),
    );
    return EXIT.ok;
  }
  if (action === "profile") {
    const raw = context.args[2];
    if (!raw) usageError(CLI_LABELS.missingArgument("config stt profile", LABELS.sttProfileArg));
    return setSttProfile(context, parseSttProfile(raw));
  }
  if (action === "model") {
    const raw = context.args[2]?.trim();
    if (!raw) usageError(CLI_LABELS.missingArgument("config stt model", LABELS.sttModelArg));
    return setGeminiModel(context, raw === "default" ? null : raw);
  }
  if (action === "key") {
    const raw = (context.args[2] ?? (await readStdinSecret())).trim();
    if (!raw) usageError(LABELS.sttKeyFromStdin);
    return setGeminiApiKey(context, raw);
  }
  usageError(CLI_LABELS.unknownSubcommand("config stt", action));
}

async function tts(context: CliContext): Promise<number> {
  const action = context.args[1] ?? "status";
  const client = await controllerClient(context);
  if (!client) return EXIT.error;
  if (action === "status") {
    const status = await client.tts({ signal: context.signal });
    emit(context, status, (value) =>
      !value.supported
        ? [LABELS.ttsUnsupported]
        : table([
            LABELS.ttsHeader,
            ...value.voices.map((voice) => [
              voice.id,
              voice.name,
              voice.accent,
              voice.quality,
              formatBytes(voice.sizeBytes),
              voice.installed ? LABELS.ttsInstalled : voice.installing ? LABELS.ttsInstalling(formatPercent(voice.progress)) : LABELS.ttsAvailable,
            ]),
          ]),
    );
    return EXIT.ok;
  }
  if (action === "install") {
    const voiceId = context.args[2]?.trim();
    if (!voiceId) usageError(CLI_LABELS.missingArgument("config tts install", LABELS.ttsVoiceArg));
    const status = await client.installTtsVoice(voiceId, { signal: context.signal });
    emit(context, status, () => [LABELS.ttsInstallStarted(voiceId)]);
    return EXIT.ok;
  }
  if (action === "delete") {
    const voiceId = context.args[2]?.trim();
    if (!voiceId) usageError(CLI_LABELS.missingArgument("config tts delete", LABELS.ttsVoiceArg));
    const status = await client.deleteTtsVoice(voiceId, { signal: context.signal });
    emit(context, status, () => [LABELS.ttsDeleted(voiceId)]);
    return EXIT.ok;
  }
  usageError(CLI_LABELS.unknownSubcommand("config tts", action));
}

async function machines(context: CliContext): Promise<number> {
  const action = context.args[1] ?? "list";
  if (action === "list") {
    const data = await readConfig(context.runtime.configFile);
    const entries = readMachineEntries(data).map((entry) => ({
      name: entry.name,
      url: entry.url,
      type: entry.direct ? LABELS.machineDirect : entry.local ? LABELS.machineLocal : LABELS.machineRemote,
      active: Boolean(entry.active),
    }));
    emit(context, entries, (rows) =>
      rows.length
        ? table([
            LABELS.machinesHeader,
            ...rows.map((row) => [row.name ?? LABELS.none, row.url, row.type, row.active ? "*" : LABELS.none]),
          ])
        : [LABELS.machineNone],
    );
    return EXIT.ok;
  }
  if (action === "use") {
    const target = context.args[2]?.trim();
    if (!target) usageError(CLI_LABELS.missingArgument("config machines use", LABELS.machineNameArg));
    const data = await readConfig(context.runtime.configFile);
    const entries = readMachineEntries(data);
    const wanted = target.toLowerCase();
    const byName = entries.filter((entry) => entry.name?.toLowerCase() === wanted);
    const matches = byName.length ? byName : entries.filter((entry) => entry.url.toLowerCase() === wanted || hostOf(entry.url) === wanted);
    if (matches.length === 0) throw new IpcError("not_found", LABELS.machineNotFound(target));
    if (matches.length > 1) throw new IpcError("invalid_argument", LABELS.machineAmbiguous(target));
    const machine = matches[0]!;
    if (!machine.token) throw new IpcError("unavailable", LABELS.machineSealed(machine.name ?? machine.url));
    await updateConfig(context.runtime.configFile, (current) => {
      const existing = Array.isArray(current.machines)
        ? (current.machines as Array<Record<string, unknown>>).find((item) => item?.url === machine.url)
        : undefined;
      const pairingUrl = typeof existing?.pairingUrl === "string" ? existing.pairingUrl : null;
      return storeConnection(current, { apiUrl: machine.url, token: machine.token, name: machine.name, pairingUrl }, null);
    });
    const label = machine.name ?? machine.url;
    emit(context, { ok: true, name: machine.name, url: machine.url }, () => [LABELS.machineSwitched(label)]);
    return EXIT.ok;
  }
  if (action === "add") {
    const link = context.args[2]?.trim();
    if (!link) usageError(CLI_LABELS.missingArgument("config machines add", LABELS.machineLinkArg));
    const parsed = inputFromPairingLink(link);
    if (!parsed.ok) usageError(LABELS.invalid("link", LABELS.expected.link));
    await updateConfig(context.runtime.configFile, (current) =>
      storeMachine(current, parsed.value, { activate: true, local: false, sealWith: null }),
    );
    const label = parsed.value.name ?? parsed.value.apiUrl;
    emit(context, { ok: true, name: parsed.value.name, url: parsed.value.apiUrl }, () => [LABELS.machineAdded(label)]);
    return EXIT.ok;
  }
  usageError(CLI_LABELS.unknownSubcommand("config machines", action));
}

const ACTIONS: Readonly<Record<string, (context: CliContext) => Promise<number>>> = {
  get,
  list,
  set,
  unset,
  path,
  providers,
  accounts,
  stt,
  tts,
  machines,
};

export default defineCommand({
  name: "config",
  trigger: { subcommand: "config" },
  summary: CLI_LABELS.summary.config,
  usage: CLI_LABELS.usageLines.config,
  flags: ["reveal", "force"],
  run: (context) =>
    guarded(context, async () => {
      const name = context.args[0] ?? "get";
      const action = ACTIONS[name];
      if (!action) usageError(CLI_LABELS.unknownSubcommand("config", name));
      return action(context);
    }),
});
