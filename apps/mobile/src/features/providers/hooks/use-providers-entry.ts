import { enabledProviders } from "@tesseract/protocol";

import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";

import { PROVIDERS_COPY } from "../utils/content";
import { useProviders } from "./use-providers";

/** The row in Settings. */
export function useProvidersEntry() {
  const nav = useSandboxNavigation();
  const { settings, unsupported } = useProviders();
  const names = settings ? enabledProviders(settings).map(({ name }) => name).join(", ") || PROVIDERS_COPY.entryNone : PROVIDERS_COPY.subtitle;
  return { title: PROVIDERS_COPY.title, subtitle: unsupported ? PROVIDERS_COPY.entryUnsupported : names, open: nav.providers };
}
