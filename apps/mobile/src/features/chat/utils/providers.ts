import {
  AGENT_RUN_MODELS,
  choosesAgent,
  CLAUDE_EFFORTS,
  effectiveSelection,
  enabledProviders,
  findProvider,
  type AgentKind,
  type AgentRunChoice,
  type OpencodeModelList,
  type Provider,
  type ProviderSelection,
  type ProviderSettings,
  type StartAgentRun,
} from "@tesseract/protocol";

import type { Icon } from "phosphor-react-native";

import { needsAttention, providerHeadline } from "@/features/providers/utils/status";

import { AGENT_DETAILS, DEFAULT_AGENT } from "./agents";
import { COMPOSER_PROVIDER_COPY } from "./content";
import { AGENT_MODEL_DETAILS } from "./models";
import type { ComposerOption } from "./options";

const LEGACY_DEFAULTS = {
  builtIn: true,
  accentColor: null,
  enabled: true,
  state: "ready",
  message: null,
  version: null,
  resolvedPath: null,
  auth: { state: "unknown", label: null },
  config: { binaryPath: null, homePath: null, launchArgs: [] },
  env: [],
  defaultEfforts: [],
  checkedAt: null,
} satisfies Partial<Provider>;

const legacyModel = (id: string, label: string, efforts: readonly string[] = []) => ({ id, label, efforts: [...efforts], custom: false, hidden: false, favorite: false });

/** What a controller without providers can run: Claude and opencode, as before there were providers. */
export function legacyProviders(opencode: OpencodeModelList): ProviderSettings {
  return {
    providers: [
      {
        ...LEGACY_DEFAULTS,
        id: "claude",
        agent: "claude",
        name: AGENT_DETAILS.claude.label,
        models: AGENT_RUN_MODELS.map((id) => legacyModel(id, AGENT_MODEL_DETAILS[id].label, CLAUDE_EFFORTS)),
        defaultEfforts: [...CLAUDE_EFFORTS],
      },
      {
        ...LEGACY_DEFAULTS,
        id: "opencode",
        agent: "opencode",
        name: AGENT_DETAILS.opencode.label,
        state: opencode.available ? "ready" : "not_installed",
        models: opencode.models.map((id) => legacyModel(id, id, opencode.efforts[id])),
      },
    ],
    defaultSelection: { providerId: DEFAULT_AGENT, model: null, effort: null },
  };
}

export type ComposerStart = { agent: AgentKind | null; providerId: string | null; model: string | null; effort: string | null; fixed: boolean };

/** What a composer holds until the user picks: its chat's own provider, or the default for new chats. */
export function startingSelection(settings: ProviderSettings, { agent, providerId, model, effort, fixed }: ComposerStart): ProviderSelection | null {
  const id = providerId ?? agent ?? (fixed ? DEFAULT_AGENT : null);
  if (id && (fixed || findProvider(settings, id)?.enabled)) return { providerId: id, model, effort };
  return effectiveSelection(settings);
}

export const providerOptions = (settings: ProviderSettings): ComposerOption[] =>
  enabledProviders(settings).map((provider) => ({
    id: provider.id,
    label: provider.name,
    icon: AGENT_DETAILS[provider.agent].icon,
    accent: provider.accentColor,
    description: needsAttention(provider) ? provider.message ?? providerHeadline(provider) : AGENT_DETAILS[provider.agent].description,
    badge: needsAttention(provider) ? providerHeadline(provider) : undefined,
  }));

export type ProviderProblem = { message: string; /** Nothing can be sent until it is solved. */ blocks: boolean };

/** Why the chosen provider cannot answer, or may not; null when it is fine. */
export function providerProblem(provider: Provider | undefined, fixed: boolean): ProviderProblem | null {
  if (!provider) return { message: fixed ? COMPOSER_PROVIDER_COPY.gone : COMPOSER_PROVIDER_COPY.noneOn, blocks: true };
  if (!provider.enabled) return { message: COMPOSER_PROVIDER_COPY.off(provider.name), blocks: true };
  if (!needsAttention(provider)) return null;
  return { message: [`${provider.name}: ${providerHeadline(provider).toLowerCase()}.`, provider.message].filter(Boolean).join(" "), blocks: false };
}

/** Name and logo of what a saved choice runs with; null when it is left to the default provider. */
export function chosenAgent(settings: ProviderSettings | undefined, choice: AgentRunChoice): { label: string; icon: Icon } | null {
  if (!choosesAgent(choice)) return null;
  const provider = findProvider(settings, choice.providerId ?? choice.agent ?? DEFAULT_AGENT);
  const details = AGENT_DETAILS[choice.agent ?? provider?.agent ?? DEFAULT_AGENT];
  return { label: provider?.name ?? details.label, icon: details.icon };
}

export type RunChoice = Pick<StartAgentRun, "agent" | "providerId" | "model" | "effort">;

/** A saved selection as a run's fields; opencode's effort levels belong to a model, so it needs one. */
export function selectionChoice(settings: ProviderSettings): RunChoice | null {
  const selection = effectiveSelection(settings);
  const provider = findProvider(settings, selection?.providerId);
  if (!selection || !provider) return null;
  const effort = provider.agent === "opencode" && !selection.model ? null : selection.effort;
  return { agent: provider.agent, providerId: provider.id, ...(selection.model ? { model: selection.model } : {}), ...(effort ? { effort } : {}) };
}
