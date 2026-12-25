import { ACCOUNT_PICKER_LABELS } from "../../../features/agents/labels";
import { ACCOUNT_USAGE_DETAILS } from "./account-usage-details";
import { PickerPill } from "./PickerPill";
import { useAccountPicker } from "./use-account-picker";

export interface AccountPickerProps {
  projectId: string | null;
  disabled?: boolean;
}

/** Switches the Claude account of the chat's project (or the default without one); hidden with a single account. */
export function AccountPicker({ projectId, disabled }: AccountPickerProps) {
  const picker = useAccountPicker(projectId);
  if (!picker.options) return null;
  return (
    <PickerPill
      options={picker.options}
      value={picker.value}
      onChange={picker.change}
      tooltip={projectId ? ACCOUNT_PICKER_LABELS.projectTooltip : ACCOUNT_PICKER_LABELS.defaultTooltip}
      disabled={disabled || picker.busy}
      redact
      details={ACCOUNT_USAGE_DETAILS}
    />
  );
}
