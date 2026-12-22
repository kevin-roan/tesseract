import { useState } from "react";

import { useNow } from "@/features/host-shell/hooks/use-now";

import { formatDuration } from "../utils/view";

/** Time since the picture first showed; it runs through reconnects and starts over after the session ended. */
export function useSessionClock(streaming: boolean, ended: boolean): string | null {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const now = useNow(!ended);
  if (ended && startedAt !== null) setStartedAt(null);
  else if (streaming && startedAt === null) setStartedAt(now);
  return startedAt === null ? null : formatDuration(now - startedAt);
}
