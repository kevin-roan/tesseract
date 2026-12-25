import type { ReactNode } from "react";
import { ChoiceDropdown, type ChoiceDetails, type ChoiceOption } from "../../../components/ChoiceDropdown";
import { Icon } from "../../../components/Icon";
import type { SemanticColor } from "../../../theme/colors";
import type { IconName } from "../../../theme/icons";
import { PILL_GLYPH_SIZE } from "./constants";
import styles from "./PickerPill.module.css";

export interface PickerPillProps<T extends string> {
  icon?: IconName;
  iconColor?: SemanticColor;
  /** Drawn instead of `icon`, e.g. an agent's logo. */
  glyph?: ReactNode;
  options: readonly ChoiceOption<T>[];
  value: NoInfer<T>;
  tooltip: string;
  disabled?: boolean;
  redact?: boolean;
  details?: ChoiceDetails<T>;
  onChange(id: NoInfer<T>): void;
}

export function PickerPill<T extends string>({ icon, iconColor = "text-secondary", glyph, options, value, tooltip, disabled, redact, details, onChange }: PickerPillProps<T>) {
  return (
    <div className={styles.pill}>
      {glyph ?? (icon ? <Icon name={icon} size={PILL_GLYPH_SIZE} color={iconColor} /> : null)}
      <ChoiceDropdown options={options} value={value} onChange={onChange} tooltip={tooltip} disabled={disabled} redact={redact} details={details} className={styles.dropdown} />
    </div>
  );
}
