import { AGENT_MODEL_PATTERN, LIMITS, modelFitsAgent, type AgentKind, type CustomModel, type ProviderModel } from "@tesseract/protocol";

import { PROVIDER_COPY } from "./content";

export type ModelMove = "top" | "up" | "down";

const flagged = (models: readonly ProviderModel[], flag: "favorite" | "hidden", id: string): string[] =>
  models.filter((model) => (model.id === id ? !model[flag] : model[flag])).map((model) => model.id);

export const toggledFavorites = (models: readonly ProviderModel[], id: string): string[] => flagged(models, "favorite", id);

export const toggledHidden = (models: readonly ProviderModel[], id: string): string[] => flagged(models, "hidden", id);

/** The order after a move; null when there is nowhere to go. */
export function movedModels(models: readonly ProviderModel[], id: string, move: ModelMove): string[] | null {
  const order = models.map((model) => model.id);
  const from = order.indexOf(id);
  const to = move === "top" ? 0 : move === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= order.length || to === from) return null;
  order.splice(from, 1);
  order.splice(to, 0, id);
  return order.slice(0, LIMITS.maxProviderModels);
}

export const customModels = (models: readonly ProviderModel[]): CustomModel[] =>
  models.filter((model) => model.custom).map(({ id, label }) => (label === id ? { id } : { id, label }));

export function modelIdError(models: readonly ProviderModel[], agent: AgentKind, id: string): string | null {
  if (models.some((model) => model.id === id)) return PROVIDER_COPY.modelIdTaken;
  if (!AGENT_MODEL_PATTERN.test(id)) return PROVIDER_COPY.modelIdInvalid;
  if (modelFitsAgent({ agent, model: id })) return null;
  return agent === "opencode" ? PROVIDER_COPY.modelIdOpencode : PROVIDER_COPY.modelIdClaude;
}

export function findModels(models: readonly ProviderModel[], query: string): readonly ProviderModel[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return models.filter(({ id, label }) => words.every((word) => `${label} ${id}`.toLowerCase().includes(word)));
}

/** The id where the name differs from it, the effort levels, and whether the user added it. */
export function modelDetail({ id, label, efforts, custom }: ProviderModel): string | undefined {
  return [label === id ? null : id, efforts.join(", "), custom ? PROVIDER_COPY.modelCustom : null].filter(Boolean).join(" · ") || undefined;
}
