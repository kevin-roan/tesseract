import { useCallback, useMemo, useState } from "react";
import type { Provider } from "@tesseract/protocol";

import { runtimeError, runtimeFields, runtimePatch, runtimeText, type RuntimeDraft, type RuntimeField } from "../utils/runtime";
import type { ProviderUpdate } from "./use-provider-update";

/** The fields its agent takes, edited together and saved with one button. */
export function useProviderRuntime(provider: Provider | undefined, { save, saving }: ProviderUpdate) {
  const [draft, setDraft] = useState<RuntimeDraft>({});
  const change = useCallback((field: RuntimeField, text: string) => setDraft((current) => ({ ...current, [field]: text })), []);

  const fields = useMemo(
    () =>
      provider
        ? runtimeFields(provider.agent).map((field) => ({
            ...field,
            value: draft[field.id] ?? runtimeText(provider.config, field.id),
            error: runtimeError(field.id, draft[field.id]),
          }))
        : [],
    [provider, draft],
  );
  const patch = useMemo(() => (provider ? runtimePatch(provider.config, draft) : null), [provider, draft]);
  const canSave = patch !== null && fields.every((field) => !field.error);
  const saveAll = useCallback(() => {
    if (patch && canSave) save("runtime", { config: patch }, () => setDraft({}));
  }, [patch, canSave, save]);

  return { fields, change, canSave, save: saveAll, saving: saving === "runtime" };
}

export type ProviderRuntimeState = ReturnType<typeof useProviderRuntime>;
