import { useProviderSettings } from "@/features/sandbox/hooks/use-sandbox-queries";

/** The computer's agent providers; `unsupported` on a controller too old to have them. */
export function useProviders() {
  const query = useProviderSettings();
  return {
    settings: query.data ?? undefined,
    unsupported: query.data === null,
    loading: query.isLoading,
    error: query.data === undefined ? query.error : null,
    retry: query.refetch,
  };
}
