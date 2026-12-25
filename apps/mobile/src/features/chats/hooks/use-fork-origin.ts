import { useMemo } from "react";
import type { ClaudeSession } from "@tesseract/protocol";

import { useAgentRuns } from "@/features/sandbox/hooks/use-sandbox-queries";

import { forkOriginLookup, type ForkOriginLookup } from "../utils/forks";

/** Finds the chat a run or session was forked from; `sessions` name originals that no run of the app started. */
export function useForkOrigin(sessions?: readonly ClaudeSession[]): ForkOriginLookup {
  const { data } = useAgentRuns();
  return useMemo(() => forkOriginLookup(sessions, data), [sessions, data]);
}
