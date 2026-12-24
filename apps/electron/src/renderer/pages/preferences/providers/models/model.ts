import { AgentModelSchema, modelFitsAgent, type Provider, type ProviderModel, type UpdateProvider } from "@tesseract/protocol";
import { MODEL_LABELS } from "../labels";

const idsOf = (models: readonly ProviderModel[]) => models.map((model) => model.id);

const toggled = (ids: readonly string[], id: string, on: boolean) => (on ? [...ids.filter((entry) => entry !== id), id] : ids.filter((entry) => entry !== id));

const customEntries = (provider: Provider) =>
  provider.models.filter((model) => model.custom).map(({ id, label }) => (label === id ? { id } : { id, label }));

export function filterModels(models: readonly ProviderModel[], query: string): readonly ProviderModel[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return models;
  return models.filter((model) => words.every((word) => `${model.label} ${model.id}`.toLowerCase().includes(word)));
}

export function setFavorite(provider: Provider, id: string, favorite: boolean): UpdateProvider {
  return { favoriteModels: toggled(idsOf(provider.models.filter((model) => model.favorite)), id, favorite) };
}

/** Shows or hides `models` and leaves the provider's other models as they are. */
export function setHidden(provider: Provider, models: readonly ProviderModel[], hidden: boolean): UpdateProvider {
  const changed = new Set(idsOf(models));
  return { hiddenModels: idsOf(provider.models.filter((model) => (changed.has(model.id) ? hidden : model.hidden))) };
}

export function moveModel(provider: Provider, id: string, step: -1 | 1): UpdateProvider | null {
  const order = idsOf(provider.models);
  const from = order.indexOf(id);
  const to = from + step;
  if (from === -1 || to < 0 || to >= order.length) return null;
  [order[from], order[to]] = [order[to]!, order[from]!];
  return { modelOrder: order };
}

export function addCustomModel(provider: Provider, id: string): UpdateProvider {
  return { customModels: [...customEntries(provider), { id }] };
}

export function removeCustomModel(provider: Provider, id: string): UpdateProvider {
  return { customModels: customEntries(provider).filter((model) => model.id !== id) };
}

export function customModelError(provider: Provider, id: string): string | null {
  const { errors } = MODEL_LABELS;
  if (!AgentModelSchema.safeParse(id).success) return errors.invalid;
  if (!modelFitsAgent({ agent: provider.agent, model: id })) return provider.agent === "opencode" ? errors.opencode : errors.invalid;
  return provider.models.some((model) => model.id === id) ? errors.duplicate : null;
}

export function modelDetail(model: ProviderModel): string {
  return [model.label === model.id ? null : model.id, model.efforts.length > 0 ? MODEL_LABELS.efforts(model.efforts) : null].filter(Boolean).join(" · ");
}

export function countLabel(models: readonly ProviderModel[]): string {
  if (models.length === 1 && !models[0]!.hidden) return MODEL_LABELS.one;
  return MODEL_LABELS.count(models.filter((model) => !model.hidden).length, models.length);
}
