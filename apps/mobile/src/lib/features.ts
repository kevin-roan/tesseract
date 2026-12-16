export type Feature = "sandbox";

const KNOWN: readonly Feature[] = ["sandbox"];

/** `EXPO_PUBLIC_TESSERACT_FEATURES`: a comma list such as `sandbox`. */
export function parseFeatures(value: string | undefined): ReadonlySet<Feature> {
  const names = (value ?? "").split(",").map((name) => name.trim().toLowerCase());
  return new Set(KNOWN.filter((feature) => names.includes(feature)));
}

const enabled = parseFeatures(process.env.EXPO_PUBLIC_TESSERACT_FEATURES);

export const isFeatureEnabled = (feature: Feature, features: ReadonlySet<Feature> = enabled): boolean => features.has(feature);

/**
 * Sandbox-only UI (sync, the display, linking a sandbox to the host emulator, sandbox setup) is off unless the build turns
 * it on, or the connected computer is itself a sandbox so an existing pairing keeps working. The host emulator and
 * Simulator themselves are never behind it: direct access links them automatically.
 */
export const sandboxFeature = (runtime: string | undefined, features: ReadonlySet<Feature> = enabled): boolean =>
  runtime === "sandbox" || isFeatureEnabled("sandbox", features);
