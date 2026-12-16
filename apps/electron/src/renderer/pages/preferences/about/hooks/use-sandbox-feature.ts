import { useCallback } from "react";
import { formatFeatureList, parseFeatureList, resolveFeatures } from "../../../../../shared/features";
import { runtime } from "../../../../app/runtime";
import { useSettings, useUpdateSettings } from "../../../../app/settings";
import { ipc } from "../../../../lib/ipc";

/** The hidden `sandbox` feature switch (src/shared/features.ts): saved in settings, applied on the next launch. */
export function useSandboxFeature() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const forced = parseFeatureList(runtime.featuresEnv).includes("sandbox");
  const saved = resolveFeatures({ settings: settings.features }).sandbox;
  const next = forced || saved;
  const set = useCallback(
    (enabled: boolean) => update.mutate({ features: formatFeatureList({ ...resolveFeatures({ settings: settings.features }), sandbox: enabled }) }),
    [settings.features, update],
  );
  return {
    checked: next,
    forced,
    pendingRelaunch: next !== runtime.features.sandbox,
    busy: update.isPending,
    set,
    relaunch: () => void ipc.app.relaunch().catch(() => undefined),
  };
}
