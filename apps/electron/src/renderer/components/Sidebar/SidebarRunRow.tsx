import type { MouseEvent } from "react";
import { cx } from "../../lib/cx";
import type { Tone } from "../../theme/colors";
import { useContextMenu, type MenuPoint } from "../ActionMenu";
import { Icon } from "../Icon";
import { Spinner } from "../Spinner";
import { Text } from "../Text";
import { SIDEBAR } from "./constants";
import styles from "./Sidebar.module.css";

export interface SidebarRunRowProps {
  title: string;
  tone?: Tone;
  running?: boolean;
  time?: string;
  /** Part of the multi-selection (distinct from the open page). */
  checked?: boolean;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  /** Right-click, long-press or the menu key. */
  onMenu?: (point: MenuPoint) => void;
  className?: string;
}

export function SidebarRunRow({ title, running = false, time, checked = false, onClick, onMenu, className }: SidebarRunRowProps) {
  const menu = useContextMenu((point) => onMenu?.(point), { disabled: !onMenu });
  return (
    <button
      type="button"
      className={cx(styles.runRow, running && styles.running, checked && styles.runChecked, className)}
      title={title}
      aria-pressed={checked || undefined}
      data-checked={checked || undefined}
      onClick={onClick}
      {...menu}
    >
      <span className={styles.runIndicator}>
        {running ? <Spinner size={SIDEBAR.runIndicatorSpinner} className={styles.runSpinner} /> : null}
      </span>
      <Text variant="bodySmall" color="text-secondary" className={styles.runTitle}>
        {title}
      </Text>
      {checked ? (
        <span className={styles.runCheck}>
          <Icon name="check" size={SIDEBAR.runCheckIcon} />
        </span>
      ) : time ? (
        <Text variant="caption" color="text-tertiary" className={styles.runTime}>
          {time}
        </Text>
      ) : null}
    </button>
  );
}
