import { readConfig } from "../src/core/config";
import { FEATURES_ENV, FEATURES_SETTINGS_KEY, resolveFeatures, type FeatureFlags } from "../src/shared/features";
import type { CliCommand } from "./types";

/** The same optional features as the desktop app: `TESSERACT_FEATURES`, or the `features` key of the settings file. */
export async function cliFeatures(env: NodeJS.ProcessEnv, configFile: string): Promise<FeatureFlags> {
  const data = await readConfig(configFile).catch(() => ({}) as Record<string, unknown>);
  const saved = data[FEATURES_SETTINGS_KEY];
  return resolveFeatures({ env: env[FEATURES_ENV], settings: typeof saved === "string" ? saved : null });
}

export function commandVisible(command: CliCommand, features: FeatureFlags): boolean {
  return !command.hidden && (!command.feature || features[command.feature]);
}

export function commandSummary(command: CliCommand, features: FeatureFlags): string {
  return features.sandbox ? command.summary : (command.hostSummary ?? command.summary);
}
