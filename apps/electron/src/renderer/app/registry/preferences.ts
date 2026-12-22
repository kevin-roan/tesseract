import { preferencesSectionEnabled, type FeatureFlags } from "../../../shared/features";
import type { PreferencesSectionDefinition } from "../define";
import { runtime } from "../runtime";

const modules = import.meta.glob<{ default: PreferencesSectionDefinition }>(
  "../../pages/preferences/sections/*/section.ts",
  { eager: true },
);

const REGISTERED: readonly PreferencesSectionDefinition[] = Object.values(modules)
  .map((module) => module.default)
  .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

export function featurePreferencesSections(features: FeatureFlags): readonly PreferencesSectionDefinition[] {
  return REGISTERED.filter((section) => preferencesSectionEnabled(section.id, features));
}

export const PREFERENCES_SECTIONS: readonly PreferencesSectionDefinition[] = featurePreferencesSections(runtime.features);

const SANDBOX_SECTIONS: readonly PreferencesSectionDefinition[] = featurePreferencesSections({ ...runtime.features, sandbox: true });

export function preferencesSectionsFor(sandboxUi: boolean): readonly PreferencesSectionDefinition[] {
  return sandboxUi ? SANDBOX_SECTIONS : PREFERENCES_SECTIONS;
}

export function findPreferencesSection(id: string | null | undefined, sections = PREFERENCES_SECTIONS): PreferencesSectionDefinition | undefined {
  return sections.find((section) => section.id === id) ?? sections[0];
}
