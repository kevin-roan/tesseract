import { useCallback } from "react";
import { useNavigateTo } from "../../app/navigation";
import { useAgentRuns } from "../../features/agents/hooks/use-agent-runs";
import { useAgentsUi } from "../../features/agents/store";
import type { SpeechSource } from "../../features/speech";
import { newestTurn } from "../spoken-chat";

/** How to go back to the chat a reply is read from, at its newest turn. */
export function useOpenSpokenChat() {
  const navigateTo = useNavigateTo();
  const { runs } = useAgentRuns();
  const session = useAgentsUi((state) => state.selectedSession);
  return useCallback(
    ({ runId, sessionId }: SpeechSource) => {
      const turn = newestTurn(runs ?? [], { runId, sessionId });
      if (turn) return () => navigateTo("agents", { runId: turn });
      return session && session.sessionId === sessionId ? () => navigateTo("agents", { session }) : undefined;
    },
    [navigateTo, runs, session],
  );
}
