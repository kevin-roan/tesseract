import { DEFAULT_AGENT_KIND, type AgentKind } from "@tesseract/protocol";
import { useMemo } from "react";
import { MODEL_LABELS } from "../../../features/agents/labels";
import { agentModelOptions } from "../../../features/agents/model";
import { PickerPill } from "./PickerPill";
import { useOpencodeModels } from "./use-opencode-models";

export interface ModelPickerProps {
  value: string;
  agent?: AgentKind;
  disabled?: boolean;
  onChange(model: string): void;
}

/** Claude's model aliases, or the models opencode has on this machine when it is the agent. */
export function ModelPicker({ value, agent = DEFAULT_AGENT_KIND, disabled, onChange }: ModelPickerProps) {
  const opencodeModels = useOpencodeModels(agent === "opencode");
  const options = useMemo(() => agentModelOptions(agent, opencodeModels, value), [agent, opencodeModels, value]);
  return <PickerPill icon="caret-down" options={options} value={value} onChange={onChange} tooltip={MODEL_LABELS.model} disabled={disabled} />;
}
