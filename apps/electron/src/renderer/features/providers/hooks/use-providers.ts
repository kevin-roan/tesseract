import { useQueryClient } from "@tanstack/react-query";
import type { ProviderSettings } from "@tesseract/protocol";
import { useEffect } from "react";
import { useApiQuery } from "../../../app/data";
import { PROVIDERS_KEY } from "../constants";
import { fetchProviders } from "../fetch";
import { shareProvidersSync } from "../sync";

export interface ProvidersState {
  settings: ProviderSettings | undefined;
  isLoading: boolean;
  /** The controller is too old to have providers. */
  unsupported: boolean;
  error: Error | null;
  retry(): void;
}

export function useProviders(): ProvidersState {
  const queryClient = useQueryClient();
  useEffect(() => shareProvidersSync(queryClient), [queryClient]);
  const query = useApiQuery<ProviderSettings | null>(PROVIDERS_KEY, fetchProviders);
  return {
    settings: query.data ?? undefined,
    isLoading: query.isLoading,
    unsupported: query.data === null,
    error: query.error,
    retry: () => void query.refetch(),
  };
}
