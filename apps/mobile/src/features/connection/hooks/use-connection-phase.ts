import { useEffect, useState } from "react";

import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";
import { useSandboxIssue, useSandboxLink } from "@/features/sandbox/hooks/use-sandbox-events";

import type { ConnectionPhase } from "../types";
import { CONNECTED_HOLD_MS, CONNECTION_GRACE_MS } from "../utils/constants";
import { connectionProblem, nextPhase } from "../utils/status";
import { useOnline } from "./use-online";

/**
 * Red while the device is offline, yellow while the computer is being reached again, then green for a moment once it
 * is back. Problems shorter than the grace period never show.
 */
export function useConnectionPhase(): { phase: ConnectionPhase | null; name: string | null } {
  const online = useOnline();
  const link = useSandboxLink();
  const issue = useSandboxIssue();
  const { sandbox } = useSandboxClient();
  const problem = connectionProblem({ online, link, issue });
  const [phase, setPhase] = useState<ConnectionPhase | null>(null);
  const next = nextPhase(phase, problem);
  if (next !== phase) setPhase(next);

  useEffect(() => {
    if (problem && !phase) {
      const timer = setTimeout(() => setPhase(problem), CONNECTION_GRACE_MS);
      return () => clearTimeout(timer);
    }
    if (phase === "connected") {
      const timer = setTimeout(() => setPhase(null), CONNECTED_HOLD_MS);
      return () => clearTimeout(timer);
    }
  }, [phase, problem]);

  return { phase, name: sandbox?.name ?? null };
}
