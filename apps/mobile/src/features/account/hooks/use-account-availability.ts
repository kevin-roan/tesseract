import { useMemo } from "react";

import { isTailnetAvailable } from "@/features/tailnet";

import { accountAvailability } from "../utils/availability";
import { isAccountServiceConfigured } from "../utils/config";

/** Whether this build can sign in and join the Tesseract Network; `notice` explains why not. */
export function useAccountAvailability() {
  return useMemo(() => accountAvailability(isAccountServiceConfigured(), isTailnetAvailable()), []);
}
