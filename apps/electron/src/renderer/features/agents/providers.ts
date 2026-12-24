import {
  AgentKindSchema,
  AGENT_RUN_MODELS,
  choosesAgent,
  CLAUDE_EFFORTS,
  DEFAULT_AGENT_KIND,
  effectiveSelection,
  enabledProviders,
  findProvider,
  pickableModels,
  PROVIDER_DRIVERS,
  providerEfforts,
  type AgentKind,
  type AgentRun,
  type AgentRunChoice,
  type OpencodeModelList,
  type Provider,
  type ProviderModel,
  type ProviderSettings,
  type StartAgentRun,
} from "@tesseract/protocol";
import type { ChoiceOption } from "../../components/ChoiceDropdown/model";
import { DEFAULT_EFFORT_KEY, DEFAULT_MODEL_KEY } from "./constants";
import { MODEL_LABELS, PROVIDER_LABELS } from "./labels";
import { plainText, runAgentModel, runEffort } from "./model";

/** What a composer starts a run with. */
export interface AgentChoice {
  providerId: string;
  agent: AgentKind;
  /** A model id of the provider; `DEFAULT_MODEL_KEY` is the CLI's own default. */
  model: string;
  /** An effort level of `model`; `DEFAULT_EFFORT_KEY` is the model's default. */
  effort: string;
}

export type StartChoice = Pick<StartAgentRun, "agent" | "providerId" | "model" | "effort">;

function plainProvider(agent: AgentKind, given: Partial<Provider> = {}): Provider {
  return {
    id: agent,
    agent,
    builtIn: true,
    name: PROVIDER_DRIVERS[agent].label,
    accentColor: null,
    enabled: true,
    state: "ready",
    message: null,
    version: null,
    resolvedPath: null,
    auth: { state: "unknown", label: null },
    config: { binaryPath: null, homePath: null, launchArgs: [] },
    env: [],
    models: [],
    defaultEfforts: [],
    checkedAt: null,
    ...given,
  };
}

const listedModel = (id: string, label: string, efforts: readonly string[]): ProviderModel => ({ id, label, efforts: [...efforts], custom: false, hidden: false, favorite: false });

/** Claude and OpenCode, for a controller without providers. */
export function legacyProviderSettings(opencode?: Pick<OpencodeModelList, "models" | "efforts">): ProviderSettings {
  return {
    providers: [
      plainProvider("claude", { models: AGENT_RUN_MODELS.map((model) => listedModel(model, MODEL_LABELS[model], CLAUDE_EFFORTS)), defaultEfforts: [...CLAUDE_EFFORTS] }),
      plainProvider("opencode", { models: (opencode?.models ?? []).map((model) => listedModel(model, model, opencode?.efforts[model] ?? [])) }),
    ],
    defaultSelection: { providerId: DEFAULT_AGENT_KIND, model: null, effort: null },
  };
}

/** Why a provider can't run right now; null when it can, or while that is still being checked. */
export function providerIssue(provider: Provider): string | null {
  if (provider.state === "ready" || provider.state === "checking") return null;
  return provider.message ? plainText(provider.message) : PROVIDER_LABELS.states[provider.state];
}

/** The user's pick while its provider is on, else what new chats start with; null when every provider is off. */
export function resolveChoice(settings: ProviderSettings, picked: AgentChoice | null): AgentChoice | null {
  const enabled = enabledProviders(settings);
  if (picked && enabled.some(({ id, agent }) => id === picked.providerId && agent === picked.agent)) return picked;
  const selection = effectiveSelection(settings);
  const provider = findProvider(settings, selection?.providerId);
  if (!selection || !provider) return null;
  return { providerId: provider.id, agent: provider.agent, model: selection.model ?? DEFAULT_MODEL_KEY, effort: selection.effort ?? DEFAULT_EFFORT_KEY };
}

/** The effort after picking another model: kept when that model has it. */
export function keptEffort(provider: Provider, model: string, effort: string): string {
  return providerEfforts(provider, model).includes(effort) ? effort : DEFAULT_EFFORT_KEY;
}

export function pickModel(provider: Provider, model: string, effort: string): AgentChoice {
  return { providerId: provider.id, agent: provider.agent, model, effort: keptEffort(provider, model, effort) };
}

/** The part of a start request that says what runs it: always the agent and provider, a model and effort only when chosen. */
export function startChoice({ agent, providerId, model, effort }: AgentChoice): StartChoice {
  const chosen = runAgentModel(agent, model);
  const level = runEffort(agent, model, effort);
  return { agent, providerId, ...(chosen ? { model: chosen } : {}), ...(level ? { effort: level } : {}) };
}

/** A saved choice as the pickers hold it; null when it is left to the default provider. */
export function savedChoice(saved: AgentRunChoice | null | undefined): AgentChoice | null {
  if (!saved || !choosesAgent(saved)) return null;
  const agent = saved.agent ?? AgentKindSchema.safeParse(saved.providerId).data ?? DEFAULT_AGENT_KIND;
  return { agent, providerId: saved.providerId ?? agent, model: saved.model ?? DEFAULT_MODEL_KEY, effort: saved.effort ?? DEFAULT_EFFORT_KEY };
}

type RunProviderRef = Pick<AgentRun, "agent" | "providerId">;

/** Runs without a provider used their agent's built-in one, whose id is the agent. */
function savedProvider(settings: ProviderSettings, run: RunProviderRef): Provider | undefined {
  const provider = findProvider(settings, run.providerId ?? run.agent);
  return provider?.agent === run.agent ? provider : undefined;
}

/** The provider a run used. A deleted one keeps its id as name and has no models. */
export function runProvider(settings: ProviderSettings, run: RunProviderRef): Provider {
  const saved = savedProvider(settings, run);
  if (saved) return saved;
  return run.providerId && run.providerId !== run.agent ? plainProvider(run.agent, { id: run.providerId, name: run.providerId, builtIn: false }) : plainProvider(run.agent);
}

/** The name to show next to the agent's logo: only for providers the user added. */
export function addedProviderName(settings: ProviderSettings, run: RunProviderRef): string | null {
  const provider = runProvider(settings, run);
  return provider.builtIn ? null : provider.name;
}

export interface ProviderBlock {
  /** Next to the locked composer. */
  short: string;
  message: string;
}

/** Why a chat can't go on: it stays with its provider, and that one is off or gone. */
export function followUpBlock(settings: ProviderSettings, run: RunProviderRef): ProviderBlock | null {
  const provider = savedProvider(settings, run);
  if (provider?.enabled) return null;
  const { name } = provider ?? runProvider(settings, run);
  const labels = provider ? PROVIDER_LABELS.off : PROVIDER_LABELS.removed;
  return { short: labels.short(name), message: labels.message(name) };
}

const defaultModelOption = { id: DEFAULT_MODEL_KEY, label: MODEL_LABELS.default };

export function modelOptions(provider: Provider, current = ""): ChoiceOption[] {
  return [defaultModelOption, ...pickableModels(provider, current).map(({ id, label }) => ({ id, label }))];
}

export interface ModelGroup {
  provider: Provider;
  options: readonly ChoiceOption[];
}

const canPick = (provider: Provider) => providerIssue(provider) === null;

function modelGroups(providers: readonly Provider[], keep: (model: ProviderModel, provider: Provider) => boolean): ModelGroup[] {
  return providers
    .filter(canPick)
    .map((provider) => ({ provider, options: pickableModels(provider).filter((model) => keep(model, provider)).map(({ id, label }) => ({ id, label })) }))
    .filter(({ options }) => options.length > 0);
}

export function favoriteGroups(providers: readonly Provider[]): ModelGroup[] {
  return modelGroups(providers, (model) => model.favorite);
}

/** Models of any provider matching every word, by label, id or provider name. */
export function searchModels(providers: readonly Provider[], query: string): ModelGroup[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return modelGroups(providers, (model, provider) => {
    const text = `${model.label} ${model.id} ${provider.name}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
