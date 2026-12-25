import { useId, type KeyboardEvent } from "react";
import { MenuItem } from "../ActionMenu";
import { IconButton } from "../IconButton";
import type { ChoiceDetails, ChoiceOption } from "./model";
import styles from "./ChoiceDropdown.module.css";

export interface ChoiceItemProps<T extends string> {
  option: ChoiceOption<T>;
  selected: boolean;
  redact: boolean;
  details?: ChoiceDetails<T>;
  expanded: boolean;
  onPick(id: T): void;
  onToggleDetails(id: T): void;
}

export function ChoiceItem<T extends string>({ option, selected, redact, details, expanded, onPick, onToggleDetails }: ChoiceItemProps<T>) {
  const detailsId = useId();
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== (expanded ? "ArrowLeft" : "ArrowRight")) return;
    event.preventDefault();
    onToggleDetails(option.id);
  };
  const item = (
    <MenuItem
      role="option"
      aria-selected={selected}
      label={option.label}
      icon={option.icon}
      iconColor={option.iconColor}
      selected={selected}
      disabled={option.disabled}
      showCheck
      redact={redact}
      className={details ? styles.optionItem : undefined}
      onClick={() => onPick(option.id)}
      onKeyDown={details ? onKeyDown : undefined}
    />
  );
  if (!details) return item;
  return (
    <div role="presentation">
      <div role="presentation" className={styles.optionRow}>
        {item}
        <IconButton
          icon={details.icon}
          label={details.label(option)}
          tooltip={null}
          size={24}
          iconSize={14}
          checked={expanded}
          aria-expanded={expanded}
          aria-controls={expanded ? detailsId : undefined}
          onClick={() => onToggleDetails(option.id)}
        />
      </div>
      {expanded ? (
        <div id={detailsId} className={styles.details}>
          {details.render(option.id)}
        </div>
      ) : null}
    </div>
  );
}
