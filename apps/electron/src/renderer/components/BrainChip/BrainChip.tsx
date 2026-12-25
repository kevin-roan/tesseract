import { cx } from "../../lib/cx";
import { Icon } from "../Icon";
import { IconButton } from "../IconButton";
import { Tooltip } from "../Tooltip";
import { BRAIN_CHIP } from "./constants";
import { BRAIN_CHIP_LABELS as L } from "./labels";
import styles from "./BrainChip.module.css";

export interface BrainChipProps {
  title: string;
  /** Why it cannot be sent. */
  problem?: string | null;
  onOpen?: () => void;
  onRemove?: () => void;
}

/** A Brain context that goes, or went, along with a message. */
export function BrainChip({ title, problem = null, onOpen, onRemove }: BrainChipProps) {
  return (
    <span className={cx(styles.chip, onRemove && styles.removable, problem !== null && styles.problem)}>
      <Icon name="brain" size={BRAIN_CHIP.iconSize} color="text-tertiary" />
      <Tooltip label={title} placement="top">
        {onOpen ? (
          <button type="button" className={styles.open} aria-label={L.open(title)} data-private="" onClick={onOpen}>
            {title}
          </button>
        ) : (
          <span className={styles.title} data-private="">
            {title}
          </span>
        )}
      </Tooltip>
      {problem ? <span className={styles.note}>{problem}</span> : null}
      {onRemove ? <IconButton icon="close" label={L.remove(title)} size={22} variant="round" className={styles.remove} onClick={onRemove} /> : null}
    </span>
  );
}
