import { CircleAlert, CircleCheck, CircleX, type LucideIcon } from "lucide-react";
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
  /** Finished and not opened yet. */
  unseen?: boolean;
  time?: string;
  /** Part of the multi-selection (distinct from the open page). */
  checked?: boolean;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  /** Right-click, long-press or the menu key. */
  onMenu?: (point: MenuPoint) => void;
  className?: string;
}

const DONE: Partial<Record<Tone, { icon: LucideIcon; className: string }>> = {
  success: { icon: CircleCheck, className: "doneSuccess" },
  danger: { icon: CircleX, className: "doneDanger" },
  warning: { icon: CircleAlert, className: "doneWarning" },
};

export function SidebarRunRow({ title, tone = "neutral", running = false, unseen = false, time, checked = false, onClick, onMenu, className }: SidebarRunRowProps) {
  const done = running ? undefined : DONE[tone];
  const menu = useContextMenu((point) => onMenu?.(point), { disabled: !onMenu });
  return (
    <button
      type="button"
      className={cx(styles.runRow, running && styles.running, unseen && styles.unseen, checked && styles.runChecked, className)}
      title={title}
      aria-pressed={checked || undefined}
      data-checked={checked || undefined}
      onClick={onClick}
      {...menu}
    >
      <span className={styles.runIndicator}>
        {running ? (
          <Spinner size={SIDEBAR.runIndicatorSpinner} className={styles.runSpinner} />
        ) : done ? (
          <Icon icon={done.icon} size={SIDEBAR.runIndicatorIcon} className={styles[done.className]} />
        ) : (
          <span className={styles.runRing} />
        )}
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
