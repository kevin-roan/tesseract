import { Icon } from "../Icon";
import { Tooltip } from "../Tooltip";
import { NEEDS_ME } from "./constants";
import { NEEDS_ME_LABELS as L } from "./labels";
import styles from "./NeedsMe.module.css";

/** Whether the chat being written to is marked for the user to check. */
export interface NeedsMeToggle {
  active: boolean;
  disabled?: boolean;
  onToggle(): void;
}

export interface NeedsMeChipProps {
  toggle: NeedsMeToggle | null | undefined;
  /** The chip shows once something is typed, and stays while the chat is marked. */
  typing: boolean;
}

export function NeedsMeChip({ toggle, typing }: NeedsMeChipProps) {
  if (!toggle || (!typing && !toggle.active)) return null;
  const { active, disabled, onToggle } = toggle;
  return (
    <div className={styles.line}>
      <Tooltip label={active ? L.clear : L.mark} placement="top">
        <button
          type="button"
          className={styles.chip}
          aria-pressed={active}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onToggle}
        >
          <Icon name={active ? "success" : "status-todo"} size={NEEDS_ME.chipIcon} />
          {L.label}
        </button>
      </Tooltip>
    </div>
  );
}
