import { PROVIDER_DRIVERS, type Provider, type ProviderModel, type ProviderSettings, type UpdateProvider } from "@tesseract/protocol";

function withCustomModels(models: readonly ProviderModel[], custom: NonNullable<UpdateProvider["customModels"]>): ProviderModel[] {
  const kept = models.filter((model) => !model.custom || custom.some(({ id }) => id === model.id));
  const added = custom
    .filter(({ id }) => !models.some((model) => model.id === id))
    .map(({ id, label }) => ({ id, label: label ?? id, efforts: [], custom: true, hidden: false, favorite: false }));
  return [...kept, ...added];
}

function ordered(models: readonly ProviderModel[], order: readonly string[]): ProviderModel[] {
  const position = (model: ProviderModel) => {
    const index = order.indexOf(model.id);
    return index === -1 ? order.length : index;
  };
  return [...models].sort((a, b) => position(a) - position(b));
}

function updatedModels(provider: Provider, body: UpdateProvider): ProviderModel[] {
  const { customModels, hiddenModels, favoriteModels, modelOrder } = body;
  const models = (customModels ? withCustomModels(provider.models, customModels) : provider.models).map((model) => ({
    ...model,
    hidden: hiddenModels ? hiddenModels.includes(model.id) : model.hidden,
    favorite: favoriteModels ? favoriteModels.includes(model.id) : model.favorite,
  }));
  return modelOrder ? ordered(models, modelOrder) : models;
}

function updatedState(provider: Provider, enabled: boolean): Provider["state"] {
  if (!enabled) return "disabled";
  return provider.state === "disabled" ? "checking" : provider.state;
}

/** What a provider looks like once `body` is saved; the controller's answer replaces it. */
export function applyProviderUpdate(provider: Provider, body: UpdateProvider): Provider {
  const enabled = body.enabled ?? provider.enabled;
  return {
    ...provider,
    enabled,
    state: updatedState(provider, enabled),
    name: body.name === null ? PROVIDER_DRIVERS[provider.agent].label : (body.name ?? provider.name),
    accentColor: body.accentColor === undefined ? provider.accentColor : body.accentColor,
    config: { ...provider.config, ...body.config },
    env: body.env?.map(({ name, secret, value }) => ({ name, secret, value: secret ? null : (value ?? "") })) ?? provider.env,
    models: updatedModels(provider, body),
  };
}

export function updateProviderIn(settings: ProviderSettings, id: string, body: UpdateProvider): ProviderSettings {
  return { ...settings, providers: settings.providers.map((provider) => (provider.id === id ? applyProviderUpdate(provider, body) : provider)) };
}
