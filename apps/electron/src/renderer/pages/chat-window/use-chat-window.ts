import { useEffect } from "react";
import { useParams } from "react-router";
import { useIncognitoRoot } from "../../app/incognito";
import { ipc } from "../../lib/ipc";
import { useAgentEvents } from "../../features/agents/hooks/use-agent-events";
import { useAgentsUi } from "../../features/agents/store";
import { useBrainEvents } from "../../features/brain/hooks/use-brain-events";
import { useVoiceHost } from "../../features/voice";
import { useChatSwitching } from "../../shell/hooks/use-chat-switching";

/** The conversation shown in a `/new` chat window; follow-ups move it to their newest turn. */
export function useChatWindow() {
  const { runId = "" } = useParams();
  useAgentEvents();
  useBrainEvents();
  useIncognitoRoot();
  useVoiceHost();
  useChatSwitching(useAgentsUi((state) => state.select));
  useEffect(() => {
    if (runId) useAgentsUi.getState().select(runId);
  }, [runId]);
  const selected = useAgentsUi((state) => state.selectedRunId);
  return { runId: selected ?? runId, close: () => void ipc.window.close() };
}
