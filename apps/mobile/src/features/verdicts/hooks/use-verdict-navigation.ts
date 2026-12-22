import { useMemo } from "react";
import { router } from "expo-router";

import { newVerdictRoute, verdictRoute, VERDICTS_ROUTE } from "../utils/routes";

export function useVerdictNavigation() {
  return useMemo(
    () => ({
      list: () => router.push(VERDICTS_ROUTE),
      open: (id: string) => router.push(verdictRoute(id)),
      create: (runIds: readonly string[] = []) => router.push(newVerdictRoute(runIds)),
      replaceWith: (id: string) => router.replace(verdictRoute(id)),
      back: () => (router.canGoBack() ? router.back() : router.replace("/")),
    }),
    [],
  );
}
