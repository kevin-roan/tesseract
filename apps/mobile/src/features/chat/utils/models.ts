import { AGENT_RUN_MODELS, pickableModels, type AgentKind, type AgentRunModel, type Provider, type ProviderModel } from "@tesseract/protocol";
import { BrainIcon, CpuIcon, FeatherIcon, LightningIcon, StarIcon, type Icon } from "phosphor-react-native";

import type { ComposerOption } from "./options";

export const DEFAULT_MODEL_ID = "default";

export type AgentModelId = AgentRunModel | typeof DEFAULT_MODEL_ID;

export const AGENT_MODEL_SHEET = {
  title: "Select model",
  footnote: "Applies to the next message. Default uses whatever model the account is set to.",
} as const;

type AgentModelDetails = { label: string; description: string; icon: Icon };

export const AGENT_MODEL_DETAILS: Record<AgentModelId, AgentModelDetails> = {
  default: {
    label: "Default",
    description: "The model the account is set to.",
    icon: CpuIcon,
  },
  opus: {
    label: "Opus",
    description: "Most capable, for complex work.",
    icon: BrainIcon,
  },
  sonnet: {
    label: "Sonnet",
    description: "Fast and capable for everyday tasks.",
    icon: FeatherIcon,
  },
  haiku: {
    label: "Haiku",
    description: "Fastest, for quick answers and small edits.",
    icon: LightningIcon,
  },
};

const CLAUDE_DEFAULT_OPTION: ComposerOption = { id: DEFAULT_MODEL_ID, ...AGENT_MODEL_DETAILS[DEFAULT_MODEL_ID] };

export function isAgentModel(value: string): value is AgentRunModel {
  return (AGENT_RUN_MODELS as readonly string[]).includes(value);
}

type ListedModel = Pick<ProviderModel, "id" | "label" | "favorite">;

type ModelSource = Pick<Provider, "agent" | "name">;

export const modelSheet = ({ agent, name }: ModelSource) =>
  agent === "claude"
    ? AGENT_MODEL_SHEET
    : { title: AGENT_MODEL_SHEET.title, footnote: `Models ${name} can use on this computer. Default uses its own setting.` };

const defaultModelOption = ({ agent, name }: ModelSource): ComposerOption =>
  agent === "claude"
    ? CLAUDE_DEFAULT_OPTION
    : { id: DEFAULT_MODEL_ID, label: AGENT_MODEL_DETAILS.default.label, description: `The model ${name} is set to.`, icon: CpuIcon };

/** `anthropic/claude-sonnet-4-5` → `claude-sonnet-4-5`, under its provider. */
function splitModelId(id: string): Pick<ComposerOption, "label" | "description"> {
  const [source, ...rest] = id.split("/");
  return rest.length > 0 ? { label: rest.join("/"), description: source } : { label: id };
}

export function modelOption(agent: AgentKind, { id, label, favorite }: ListedModel): ComposerOption {
  const star = favorite ? { icon: StarIcon } : {};
  if (agent === "claude" && isAgentModel(id)) return { id, ...AGENT_MODEL_DETAILS[id], label, ...star };
  if (label === id) return { id, ...splitModelId(id), ...star };
  return { id, label, description: id, ...star };
}

/** The provider's own default, then its models. */
export function modelOptions(source: ModelSource, models: readonly ListedModel[]): ComposerOption[] {
  return [defaultModelOption(source), ...models.map((model) => modelOption(source.agent, model))];
}

/** Models to pick from; `current` is listed even when the provider is gone or does not know it. */
export function listedModels(provider: Provider | undefined, current: string | null): readonly ListedModel[] {
  if (provider) return pickableModels(provider, current);
  return current ? [{ id: current, label: current, favorite: false }] : [];
}
