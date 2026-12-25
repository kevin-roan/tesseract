import type { ComponentType, LazyExoticComponent, ReactNode } from "react";
import type { OnboardingStepId, PageId, PageSection, PreferencesSectionId } from "../../shared/routes";
import type { IconName } from "../theme/icons";

type ViewComponent = ComponentType | LazyExoticComponent<ComponentType>;

export interface PageDefinition {
  id: PageId;
  title: string;
  icon: IconName;
  section: PageSection;
  order: number;
  /** Needs a sandbox: hidden while the active machine is direct access. */
  sandboxOnly?: boolean;
  component: ViewComponent;
}

/** Groups of the Settings sidebar, in order; `general` and `app` have no heading. */
export const PREFERENCES_GROUP_IDS = ["general", "connections", "devices", "sandbox", "app"] as const;
export type PreferencesGroupId = (typeof PREFERENCES_GROUP_IDS)[number];

export interface PreferencesSectionDefinition {
  id: PreferencesSectionId;
  title: string;
  icon: IconName;
  group: PreferencesGroupId;
  /** Position in the sidebar; sections of a group are next to each other. */
  order: number;
  /** Other words the Settings search finds this section by. */
  keywords?: readonly string[];
  component: ViewComponent;
}

export interface OnboardingStepDefinition {
  id: OnboardingStepId;
  title: string;
  railLabel: string;
  icon: IconName;
  optional: boolean;
  component: ViewComponent;
}

export interface GalleryEntry {
  id: string;
  title: string;
  group: string;
  width?: number;
  render(): ReactNode;
}

export const definePage = (definition: PageDefinition): PageDefinition => definition;
export const definePreferencesSection = (definition: PreferencesSectionDefinition): PreferencesSectionDefinition =>
  definition;
export const defineOnboardingStep = (definition: OnboardingStepDefinition): OnboardingStepDefinition => definition;
export const defineGalleryEntry = (entry: GalleryEntry): GalleryEntry => entry;
