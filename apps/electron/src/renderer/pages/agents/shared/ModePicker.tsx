import type { AgentRunMode } from "@tesseract/protocol";
import { MODE_LABELS } from "../../../features/agents/labels";
import { MODE_ICONS, MODE_OPTIONS } from "../../../features/agents/model";
import { PickerPill } from "./PickerPill";

export interface ModePickerProps {
  value: AgentRunMode;
  disabled?: boolean;
  onChange(mode: AgentRunMode): void;
}

export function ModePicker({ value, disabled, onChange }: ModePickerProps) {
  return <PickerPill icon={MODE_ICONS[value]} options={MODE_OPTIONS} value={value} onChange={onChange} tooltip={MODE_LABELS.mode} disabled={disabled} />;
}
