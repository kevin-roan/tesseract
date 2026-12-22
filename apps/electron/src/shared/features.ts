import type { ServiceName } from "./ipc";
import type { OnboardingStepId, PageId, PreferencesSectionId } from "./routes";

/**
 * Optional feature sets (blueprint §12, docs/architecture/electron-desktop.md). Off by default: the desktop is a
 * client for the host workspace controller on this computer. `sandbox` brings back Docker, the VM (Colima),
 * the sandbox image and build, containers, domains, the display, the Android setup wizard step, sync-back, the master
 * host and the sandbox tailnet. The Emulator page, device windows and Settings › Android work without it (direct access).
 */
export const FEATURE_IDS = ["sandbox"] as const;
export type FeatureId = (typeof FEATURE_IDS)[number];
export type FeatureFlags = Readonly<Record<FeatureId, boolean>>;

export const FEATURES_ENV = "TESSERACT_FEATURES";
export const FEATURES_SETTINGS_KEY = "features";

export const DEFAULT_FEATURES: FeatureFlags = { sandbox: false };
export const ALL_FEATURES: FeatureFlags = { sandbox: true };

export const FEATURE_PAGES: Readonly<Record<FeatureId, readonly PageId[]>> = {
  sandbox: ["containers", "domains", "display"],
};

export const FEATURE_PREFERENCES: Readonly<Record<FeatureId, readonly PreferencesSectionId[]>> = {
  sandbox: ["containers", "sandbox"],
};

export const FEATURE_ONBOARDING_STEPS: Readonly<Record<FeatureId, readonly OnboardingStepId[]>> = {
  sandbox: ["docker", "sandbox", "build", "android"],
};

/** Services whose background work (lifecycle.start) only runs with the feature on; their handlers stay registered. */
export const FEATURE_SERVICES: Readonly<Record<FeatureId, readonly ServiceName[]>> = {
  sandbox: ["docker", "sandbox", "containers", "syncback", "masterHost"],
};

/** With their feature off, these start on their first call: the renderer shows them while a sandbox is the active machine. */
export const ON_DEMAND_SERVICES: readonly ServiceName[] = ["containers", "masterHost"];

export function isFeatureId(value: string): value is FeatureId {
  return (FEATURE_IDS as readonly string[]).includes(value);
}

/** `"sandbox, other"` → `["sandbox"]`. `all` turns every feature on; unknown names are ignored. */
export function parseFeatureList(value: string | null | undefined): FeatureId[] {
  const names = (value ?? "")
    .split(/[\s,]+/)
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
  if (names.includes("all")) return [...FEATURE_IDS];
  return FEATURE_IDS.filter((id) => names.includes(id));
}

export function formatFeatureList(features: FeatureFlags): string {
  return FEATURE_IDS.filter((id) => features[id]).join(",");
}

export interface FeatureSources {
  env?: string | null;
  settings?: string | null;
}

/** The environment and the persisted setting each turn features on; neither can turn one off. */
export function resolveFeatures(sources: FeatureSources = {}): FeatureFlags {
  const enabled = new Set([...parseFeatureList(sources.env), ...parseFeatureList(sources.settings)]);
  return Object.fromEntries(FEATURE_IDS.map((id) => [id, enabled.has(id)])) as Record<FeatureId, boolean>;
}

function hiddenBy<T extends string>(map: Readonly<Record<FeatureId, readonly T[]>>, features: FeatureFlags, value: T): boolean {
  return FEATURE_IDS.some((id) => !features[id] && map[id].includes(value));
}

export function pageEnabled(id: PageId, features: FeatureFlags): boolean {
  return !hiddenBy(FEATURE_PAGES, features, id);
}

export function preferencesSectionEnabled(id: PreferencesSectionId, features: FeatureFlags): boolean {
  return !hiddenBy(FEATURE_PREFERENCES, features, id);
}

export function onboardingStepEnabled(id: OnboardingStepId, features: FeatureFlags): boolean {
  return !hiddenBy(FEATURE_ONBOARDING_STEPS, features, id);
}

export function serviceEnabled(service: ServiceName, features: FeatureFlags): boolean {
  return !hiddenBy(FEATURE_SERVICES, features, service);
}
