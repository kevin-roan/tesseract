import type { AgentRunChoice } from "@tesseract/protocol";

import RunChoicePicker from "@/features/chat/components/run-choice-picker";
import { useRunChoice } from "@/features/chat/hooks/use-run-choice";

export type VerdictAgentPickerProps = {
  value: AgentRunChoice | null;
  disabled?: boolean;
  onChange: (choice: AgentRunChoice) => void;
  testID: string;
};

/** What answers a verdict's prompt step. */
const VerdictAgentPicker = ({ value, disabled, onChange, testID }: VerdictAgentPickerProps) => {
  const choice = useRunChoice(value, onChange);
  return <RunChoicePicker choice={choice} disabled={disabled} testID={testID} />;
};

export default VerdictAgentPicker;
