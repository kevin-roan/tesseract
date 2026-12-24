import { useCallback, useState } from "react";
import type { Provider } from "@tesseract/protocol";

import { PROVIDER_ACCENTS } from "../utils/constants";
import type { ProviderUpdate } from "./use-provider-update";

/** Name and color of an added provider; null for a built-in one. */
export function useProviderIdentity(provider: Provider | undefined, { save, saving, pending }: ProviderUpdate) {
  const [draft, setDraft] = useState<string | null>(null);
  const name = draft ?? provider?.name ?? "";

  const saveName = useCallback(() => {
    const next = name.trim();
    if (!next || next === provider?.name) return setDraft(null);
    save("name", { name: next }, () => setDraft(null));
  }, [name, provider?.name, save]);
  const selectAccent = useCallback((accentColor: string | null) => save("accent", { accentColor }), [save]);

  if (!provider || provider.builtIn) return null;
  const accent = provider.accentColor;
  const known = accent === null || (PROVIDER_ACCENTS as readonly string[]).includes(accent);
  return {
    name: { value: name, onChange: setDraft, save: saveName, saving: saving === "name", changed: name.trim() !== "" && name.trim() !== provider.name },
    accent: { value: accent, options: known ? PROVIDER_ACCENTS : [accent, ...PROVIDER_ACCENTS], select: selectAccent, disabled: pending },
  };
}

export type ProviderIdentityState = NonNullable<ReturnType<typeof useProviderIdentity>>;
