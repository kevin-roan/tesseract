import { useState } from "react";

import { useActiveSandbox } from "@/features/sandbox/hooks/use-sandbox-client";

/** The computer a screen opened on. An editor stays with it, so a switch cannot save its text somewhere else. */
export function usePinnedSandbox(on: string | undefined): string | null {
  const active = useActiveSandbox()?.id ?? null;
  const [pinned] = useState(on ?? active);
  return pinned ?? active;
}
