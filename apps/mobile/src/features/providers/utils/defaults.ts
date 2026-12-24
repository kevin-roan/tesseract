import { effectiveSelection, enabledProviders, findProvider, pickableModels, providerEfforts, type ProviderSelection, type ProviderSettings } from "@tesseract/protocol";

import { PROVIDERS_COPY } from "./content";

export type DefaultField = "provider" | "model" | "effort";
export type DefaultOption = { id: string; label: string; selected: boolean };
export type DefaultRow = { id: DefaultField; label: string; value: string; options: DefaultOption[] };

/** The CLI's own choice. Not a valid model id or effort level, so it can't clash with one. */
const OWN_DEFAULT = "*";

const withDefault = (options: readonly { id: string; label: string }[], current: string | null): DefaultOption[] => [
  { id: OWN_DEFAULT, label: PROVIDERS_COPY.defaultChoice, selected: current === null },
  ...options.map(({ id, label }) => ({ id, label, selected: id === current })),
];

const row = (id: DefaultField, label: string, options: DefaultOption[]): DefaultRow => ({
  id,
  label,
  options,
  value: options.find((option) => option.selected)?.label ?? PROVIDERS_COPY.none,
});

/** What a new chat starts with; model and effort only where the provider has some to pick from. */
export function defaultRows(settings: ProviderSettings): DefaultRow[] {
  const selection = effectiveSelection(settings);
  const provider = findProvider(settings, selection?.providerId);
  const providers = enabledProviders(settings).map(({ id, name }) => ({ id, label: name, selected: id === provider?.id }));
  const rows = [row("provider", PROVIDERS_COPY.defaultProvider, providers)];
  if (!selection || !provider) return rows;
  const models = pickableModels(provider, selection.model);
  const efforts = providerEfforts(provider, selection.model);
  if (models.length > 0) rows.push(row("model", PROVIDERS_COPY.defaultModel, withDefault(models, selection.model)));
  if (efforts.length > 0) rows.push(row("effort", PROVIDERS_COPY.defaultEffort, withDefault(efforts.map((id) => ({ id, label: id })), selection.effort)));
  return rows;
}

/** The selection after a pick: another provider starts from its own defaults, another model keeps an effort it has. */
export function pickedDefault(settings: ProviderSettings, field: DefaultField, id: string): ProviderSelection | null {
  if (field === "provider") return { providerId: id, model: null, effort: null };
  const selection = effectiveSelection(settings);
  if (!selection) return null;
  const value = id === OWN_DEFAULT ? null : id;
  if (field === "effort") return { ...selection, effort: value };
  const efforts = providerEfforts(findProvider(settings, selection.providerId), value);
  return { ...selection, model: value, effort: selection.effort !== null && efforts.includes(selection.effort) ? selection.effort : null };
}
