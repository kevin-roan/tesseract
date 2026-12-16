import { FEATURES_ENV, resolveFeatures, type FeatureFlags, type FeatureId } from "../../shared/features";
import { currentSettings } from "./settings";

let launched: FeatureFlags | null = null;

export function featuresEnv(env: NodeJS.ProcessEnv = process.env): string {
  return env[FEATURES_ENV] ?? "";
}

/** Fixed for the life of the process: background services start (or not) at launch, so a change needs a relaunch. */
export function initFeatures(env: NodeJS.ProcessEnv = process.env): FeatureFlags {
  launched = resolveFeatures({ env: featuresEnv(env), settings: currentSettings().features });
  return launched;
}

export function features(): FeatureFlags {
  return launched ?? resolveFeatures({ env: featuresEnv(), settings: currentSettings().features });
}

export function hasFeature(id: FeatureId): boolean {
  return features()[id];
}
