import { PROVIDER_DRIVERS, providerIdFromName, type CreateProvider, type Provider, type ProviderSelection, type ProviderSettings, type UpdateProvider } from "@tesseract/protocol";
import { sampleProviderSettings } from "@tesseract/protocol/fixtures";
import { applyProviderUpdate } from "../../features/providers/apply-update";

const sample = (): ProviderSettings => ({ ...structuredClone(sampleProviderSettings), handoff: true });

let settings = sample();

const checked = (provider: Provider): Provider => ({ ...provider, state: provider.state === "checking" ? "ready" : provider.state, checkedAt: new Date().toISOString() });

const change = (id: string, next: (provider: Provider) => Provider) => {
  settings = { ...settings, providers: settings.providers.map((provider) => (provider.id === id ? next(provider) : provider)) };
  return settings;
};

export const providerFixture = {
  reset: () => {
    settings = sample();
  },
  get: () => settings,
  has: (id: string) => settings.providers.some((provider) => provider.id === id),
  create: ({ agent, name, id, ...fields }: CreateProvider) => {
    const base = settings.providers.find((provider) => provider.id === agent)!;
    const blank: Provider = {
      ...base,
      id: id ?? providerIdFromName(name, agent, settings.providers.map((provider) => provider.id)),
      name,
      builtIn: false,
      enabled: false,
      state: "disabled",
      message: null,
      env: [],
      models: base.models.filter((model) => !model.custom),
      config: { binaryPath: null, homePath: null, launchArgs: [] },
    };
    settings = { ...settings, providers: [...settings.providers, checked(applyProviderUpdate(blank, { enabled: true, ...fields }))] };
    return settings;
  },
  update: (id: string, body: UpdateProvider) => change(id, (provider) => checked(applyProviderUpdate(provider, body))),
  remove: (id: string) => {
    const original = sampleProviderSettings.providers.find((provider) => provider.id === id && provider.builtIn);
    const enabled = original ? PROVIDER_DRIVERS[original.agent].enabledByDefault : false;
    if (original) return change(id, () => ({ ...structuredClone(original), enabled, state: enabled ? original.state : "disabled" }));
    settings = { ...settings, providers: settings.providers.filter((provider) => provider.id !== id) };
    return settings;
  },
  refresh: (id?: string) => {
    settings = { ...settings, providers: settings.providers.map((provider) => (id === undefined || provider.id === id ? checked(provider) : provider)) };
    return settings;
  },
  setDefault: (defaultSelection: ProviderSelection) => {
    settings = { ...settings, defaultSelection };
    return settings;
  },
};
