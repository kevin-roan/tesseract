import type { AgentKind } from "@tesseract/protocol";
import { AgentLogo } from "../../../components/AgentLogo";
import { AGENT_LABELS } from "../../../features/agents/labels";
import { AGENT_OPTIONS } from "../../../features/agents/model";
import { PILL_GLYPH_SIZE } from "./constants";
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
      glyph={<AgentLogo agent={value} size={PILL_GLYPH_SIZE} />}
      options={AGENT_OPTIONS}
      value={value}
      onChange={(agent) => onChange?.(agent)}
      tooltip={fixed ? AGENT_LABELS.fixed : AGENT_LABELS.agent}
      disabled={fixed || !onChange}
    />
  );
}
