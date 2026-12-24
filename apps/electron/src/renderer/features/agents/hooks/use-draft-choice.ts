import { useCallback } from "react";
import type { AgentChoice } from "../providers";
import { useAgentsUi } from "../store";
import { useAgentChoice, type AgentChoiceState } from "./use-agent-choice";

/** The new chat draft's provider, model and effort. */
export function useDraftChoice(): AgentChoiceState {
  const picked = useAgentsUi((state) => state.draft.choice);
  const setDraft = useAgentsUi((state) => state.setDraft);
  return useAgentChoice(picked, useCallback((choice: AgentChoice) => setDraft({ choice }), [setDraft]));
}
