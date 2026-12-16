import type { ReactNode } from "react";
import { PreferenceRow } from "../../../components/PreferenceRows";
import { RadioIndicator } from "../../../components/RadioRows";
import { StatusBadge } from "../../../components/StatusBadge";

export interface ChoiceRowProps {
  title: string;
  subtitle?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  /** A short tag next to the title, e.g. "Recommended". */
  badge?: string | null;
  onSelect(): void;
}

export function ChoiceRow({ title, subtitle, checked, disabled = false, badge = null, onSelect }: ChoiceRowProps) {
  return (
    <PreferenceRow
      role="radio"
      aria-checked={checked}
      title={title}
      subtitle={subtitle}
      disabled={disabled}
      prefix={<RadioIndicator checked={checked} />}
      suffix={badge ? <StatusBadge label={badge} tone="info" /> : undefined}
      onActivate={checked ? undefined : onSelect}
      tabIndex={disabled ? -1 : 0}
    />
  );
}
