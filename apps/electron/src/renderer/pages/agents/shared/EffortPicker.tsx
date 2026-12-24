import type { Provider } from "@tesseract/protocol";
import { useMemo } from "react";
import { EFFORT_LABELS } from "../../../features/agents/labels";
import { effortNeedsModel, effortOptions } from "../../../features/agents/model";
import { PickerPill } from "./PickerPill";

export interface EffortPickerProps {
  provider: Provider;
  model: string;
  value: string;
  disabled?: boolean;
  onChange(effort: string): void;
}

/** Hidden for models without effort levels. Asks for a model first when only the provider's models have them. */
export function EffortPicker({ provider, model, value, disabled = false, onChange }: EffortPickerProps) {
  const options = useMemo(() => effortOptions(provider, model, value), [provider, model, value]);
  const needsModel = effortNeedsModel(provider, model);
  if (options.length === 1 && !needsModel) return null;
  const selected = options.find((option) => option.id === value) ?? options[0];
  return (
    <PickerPill
      icon={selected?.icon}
      iconColor={selected?.iconColor}
      options={options}
      value={value}
      onChange={onChange}
      tooltip={needsModel ? EFFORT_LABELS.needsModel : EFFORT_LABELS.effort}
      disabled={disabled || needsModel}
    />
  );
}
