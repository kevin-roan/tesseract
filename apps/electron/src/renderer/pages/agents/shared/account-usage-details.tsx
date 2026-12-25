import type { ChoiceDetails } from "../../../components/ChoiceDropdown";
import { ACCOUNT_PICKER_LABELS } from "../../../features/agents/labels";
import { AccountUsage } from "./AccountUsage";

export const ACCOUNT_USAGE_DETAILS: ChoiceDetails = {
  icon: "usage",
  label: (option) => ACCOUNT_PICKER_LABELS.usage(option.id),
  render: (accountId) => <AccountUsage accountId={accountId} />,
};
