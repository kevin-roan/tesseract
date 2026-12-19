import type { SandboxIssue, SandboxLink } from "@/features/sandbox/types";

import type { ConnectionPhase, ConnectionProblem } from "../types";

type ProblemInput = { online: boolean; link: SandboxLink; issue: SandboxIssue | null };

/**
 * No internet beats everything; otherwise a link that is not open is being retried. No computer, or one that rejected
 * the pairing (its card asks to pair again), is not a connection problem.
 */
export function connectionProblem({ online, link, issue }: ProblemInput): ConnectionProblem | null {
  if (link === "idle" || issue) return null;
  if (!online) return "offline";
  return link === "open" ? null : "reconnecting";
}

/** The phase right after `problem` changes; `null` means wait out the grace period (or nothing to show). */
export function nextPhase(phase: ConnectionPhase | null, problem: ConnectionProblem | null): ConnectionPhase | null {
  if (problem) return phase ? problem : null;
  return phase === "offline" || phase === "reconnecting" ? "connected" : phase;
}
