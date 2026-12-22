import { Icon } from "../../../components/Icon";
import { Text } from "../../../components/Text";
import styles from "./QuestionCard.module.css";

export interface QuestionOptionProps {
  label: string;
  description?: string;
  multiple: boolean;
  checked: boolean;
  disabled: boolean;
  onToggle(): void;
}

export function QuestionOption({ label, description, multiple, checked, disabled, onToggle }: QuestionOptionProps) {
  return (
    <button type="button" role={multiple ? "checkbox" : "radio"} aria-checked={checked} aria-label={label} disabled={disabled} className={styles.option} onClick={onToggle}>
      <span className={styles.mark} data-multiple={multiple || undefined} data-checked={checked || undefined}>
        {checked ? <Icon name="check" size={12} /> : null}
      </span>
      <span className={styles.optionText}>
        <Text variant="body" wrap>
          {label}
        </Text>
        {description ? (
          <Text variant="caption" color="text-tertiary" wrap>
            {description}
          </Text>
        ) : null}
      </span>
    </button>
  );
}
