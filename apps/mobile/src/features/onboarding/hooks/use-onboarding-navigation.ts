import { useMemo } from "react";
import { router, type Href } from "expo-router";

import { AUTH_ROUTES } from "@/features/account/utils/routes";
import { PAIR_MANUAL_PARAMS } from "@/features/sandbox/utils/pair-content";

export function useOnboardingNavigation() {
  return useMemo(
    () => ({
      scan: () => router.push("/pair"),
      manual: () => router.push({ pathname: "/pair", params: PAIR_MANUAL_PARAMS } as Href),
      signIn: () => router.push(AUTH_ROUTES.signIn as Href),
      signUp: () => router.push(AUTH_ROUTES.signUp as Href),
    }),
    [],
  );
}
