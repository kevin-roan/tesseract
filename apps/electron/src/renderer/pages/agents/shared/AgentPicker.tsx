import type { AgentKind } from "@tesseract/protocol";
import { AGENT_LABELS } from "../../../features/agents/labels";
import { AGENT_ICONS, AGENT_OPTIONS } from "../../../features/agents/model";
import { PickerPill } from "./PickerPill";

export interface AgentPickerProps {
  value: AgentKind;
  /** A follow-up shows its chat's agent without letting it change. */
  fixed?: boolean;
  onChange?(agent: AgentKind): void;
}

export function AgentPicker({ value, fixed = false, onChange }: AgentPickerProps) {
  return (
    <PickerPill
      icon={AGENT_ICONS[value]}
      options={AGENT_OPTIONS}
      value={value}
      onChange={(agent) => onChange?.(agent)}
      tooltip={fixed ? AGENT_LABELS.fixed : AGENT_LABELS.agent}
      disabled={fixed || !onChange}
    />
  );
}
