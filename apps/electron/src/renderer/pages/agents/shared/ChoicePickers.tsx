import type { AgentChoiceState } from "../../../features/agents/hooks/use-agent-choice";
import { AgentModelPicker } from "./AgentModelPicker";
import { EffortPicker } from "./EffortPicker";

export interface ChoicePickersProps {
  state: AgentChoiceState;
}

/** Provider, model and effort of something about to start. */
export function ChoicePickers({ state }: ChoicePickersProps) {
  const { choice, provider } = state;
  return (
    <>
      <AgentModelPicker providers={state.providers} provider={provider} model={choice?.model ?? ""} manage={state.manage} onPick={state.pick} />
      {provider && choice ? <EffortPicker provider={provider} model={choice.model} value={choice.effort} onChange={state.setEffort} /> : null}
    </>
  );
}
