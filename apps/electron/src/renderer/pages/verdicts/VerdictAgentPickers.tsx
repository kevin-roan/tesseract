import type { AgentRunChoice } from "@tesseract/protocol";
import { useAgentChoice } from "../../features/agents/hooks/use-agent-choice";
import { savedChoice, startChoice } from "../../features/agents/providers";
import { ChoicePickers } from "../agents/shared/ChoicePickers";

export interface VerdictAgentPickersProps {
  value: AgentRunChoice;
  onChange(choice: AgentRunChoice): void;
}

/** Switches what answers a prompt of a verdict that is still watching. */
export function VerdictAgentPickers({ value, onChange }: VerdictAgentPickersProps) {
  const state = useAgentChoice(savedChoice(value), (choice) => onChange(startChoice(choice)));
  return <ChoicePickers state={state} />;
}
