import {
  effectiveSelection,
  enabledProviders,
  findProvider,
  PROVIDER_DRIVERS,
  providerEfforts,
  pickableModels,
  type AgentKind,
  type Provider,
  type ProviderConfig,
  type ProviderSelection,
  type ProviderSettings,
  type UpdateProvider,
} from "@tesseract/protocol";
import type { ChoiceOption } from "../../../components/ChoiceDropdown";
import { formatUptime } from "../shared/format";
import { CLI_DEFAULT, SAFE_SHELL_WORD } from "./constants";
import { DEFAULT_LABELS, PROVIDERS_LABELS } from "./labels";
import type { EnvRow } from "./env-model";

/** What the user typed and has not saved yet; a missing field shows the saved value. */
export interface ProviderDraft {
  name?: string;
  accentColor?: string | null;
  apiKey?: string;
  binaryPath?: string;
  homePath?: string;
  launchArgs?: string;
  env?: readonly EnvRow[];
  customModel?: string;
}

export type RuntimeDraft = Record<keyof ProviderConfig, string>;

export function selectedProvider(settings: ProviderSettings, id: string | null): Provider | undefined {
  return findProvider(settings, id) ?? settings.providers[0];
}

export function checkedLabel(providers: readonly Provider[], now: number): string | null {
  if (providers.some((provider) => provider.enabled && provider.state === "checking")) return PROVIDERS_LABELS.checking;
  const times = providers.filter((provider) => provider.enabled && provider.checkedAt).map((provider) => Date.parse(provider.checkedAt!));
  if (times.length === 0) return null;
  const seconds = (now - Math.min(...times)) / 1000;
  return seconds < 60 ? PROVIDERS_LABELS.checkedNow : PROVIDERS_LABELS.checked(formatUptime(seconds));
}

const cliDefault: ChoiceOption = { id: CLI_DEFAULT, label: DEFAULT_LABELS.cliDefault };

export interface DefaultChoices {
  selection: ProviderSelection;
  providers: ChoiceOption[];
  models: ChoiceOption[];
  efforts: ChoiceOption[];
}

export function defaultChoices(settings: ProviderSettings): DefaultChoices | null {
  const selection = effectiveSelection(settings);
  const provider = findProvider(settings, selection?.providerId);
  if (!selection || !provider) return null;
  const levels = [...providerEfforts(provider, selection.model)];
  if (selection.effort && !levels.includes(selection.effort)) levels.push(selection.effort);
  return {
    selection,
    providers: enabledProviders(settings).map(({ id, name }) => ({ id, label: name })),
    models: [cliDefault, ...pickableModels(provider, selection.model).map(({ id, label }) => ({ id, label }))],
    efforts: [cliDefault, ...levels.map((level) => ({ id: level, label: level }))],
  };
}

/** Another provider starts from its CLI's own model; a model keeps the effort level when it has it. */
export function withModel(settings: ProviderSettings, selection: ProviderSelection, model: string): ProviderSelection {
  const next = model === CLI_DEFAULT ? null : model;
  const levels = providerEfforts(findProvider(settings, selection.providerId), next);
  return { ...selection, model: next, effort: selection.effort && levels.includes(selection.effort) ? selection.effort : null };
}

export function savedRuntime({ config }: Pick<Provider, "config">): RuntimeDraft {
  return { binaryPath: config.binaryPath ?? "", homePath: config.homePath ?? "", launchArgs: config.launchArgs.join("\n") };
}

function configValue(field: keyof ProviderConfig, text: string): string | null | string[] {
  if (field === "launchArgs") return text.split("\n").map((line) => line.trim()).filter(Boolean);
  return text.trim() || null;
}

/** The fields the user filled in for a new provider; null when there are none. */
export function configFromText(agent: AgentKind, text: RuntimeDraft): NonNullable<UpdateProvider["config"]> | null {
  const filled = PROVIDER_DRIVERS[agent].configFields.filter((field) => text[field].trim() !== "");
  return filled.length > 0 ? Object.fromEntries(filled.map((field) => [field, configValue(field, text[field])])) : null;
}

/** The fields of `draft` that differ from the saved ones, as the controller takes them. */
export function runtimeChanges(provider: Provider, draft: Partial<RuntimeDraft>): NonNullable<UpdateProvider["config"]> | null {
  const saved = savedRuntime(provider);
  const changed = PROVIDER_DRIVERS[provider.agent].configFields.flatMap((field) => {
    const text = draft[field];
    if (text === undefined) return [];
    const value = configValue(field, text);
    return JSON.stringify(value) === JSON.stringify(configValue(field, saved[field])) ? [] : [[field, value] as const];
  });
  return changed.length > 0 ? Object.fromEntries(changed) : null;
}

function shellWord(text: string): string {
  if (SAFE_SHELL_WORD.test(text)) return text;
  const home = text.startsWith("~/") ? "~/" : "";
  const rest = text.slice(home.length);
  return `${home}${SAFE_SHELL_WORD.test(rest) ? rest : `'${rest.replaceAll("'", "'\\''")}'`}`;
}

/** The sign-in command for this provider's own binary and config folder. */
export function loginCommand({ agent, config }: Pick<Provider, "agent" | "config">): string {
  const driver = PROVIDER_DRIVERS[agent];
  const command = config.binaryPath ? driver.loginCommand.replace(driver.command, () => shellWord(config.binaryPath!)) : driver.loginCommand;
  return driver.homeEnv && config.homePath ? `${driver.homeEnv}=${shellWord(config.homePath)} ${command}` : command;
}
