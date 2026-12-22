import { useEffect, type ReactNode } from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";

import { isRetryableError } from "@/features/sandbox/utils/errors";
import { bindQueryManagers, createQueryClient } from "@/lib/query-client";

let client: QueryClient | null = null;

/** One cache for every root in the process, so the Android floating window sees the app's live updates. */
const appQueryClient = () => (client ??= createQueryClient(isRetryableError));

export default function QueryProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    bindQueryManagers();
  }, []);

  return <QueryClientProvider client={appQueryClient()}>{children}</QueryClientProvider>;
}
