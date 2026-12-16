import { Icon } from "../../components/Icon";
import { IconButton } from "../../components/IconButton";
import { cx } from "../../lib/cx";
import { MACHINE_HOST_ICON, MACHINE_LABELS, type MachineRow } from "../../features/machines";
import styles from "./MachineMenu.module.css";

export interface MachineMenuItemProps {
  machine: MachineRow;
  onSelect(): void;
  /** Shown as a hover delete button (and on right-click) for removable machines. */
  onRemove?: () => void;
}

export function MachineMenuItem({ machine, onSelect, onRemove }: MachineMenuItemProps) {
  const remove = machine.removable ? onRemove : undefined;
  return (
    <div
      className={styles.row}
      onContextMenu={
        remove
          ? (event) => {
              event.preventDefault();
              remove();
            }
          : undefined
      }
    >
      <button
        type="button"
        role="menuitemradio"
        aria-checked={machine.active}
        tabIndex={-1}
        data-selected={machine.active || undefined}
        title={`${machine.apiUrl} · ${machine.statusLabel} · ${machine.hostLabel}`}
        className={styles.item}
        onClick={onSelect}
      >
        <span className={styles.text}>
          <span className={styles.label}>{machine.label}</span>
          <span className={styles.detail}>{`${machine.detail} · ${machine.statusLabel}`}</span>
        </span>
        {machine.host ? (
          <Icon name={MACHINE_HOST_ICON} size="sm" label={machine.hostLabel} className={styles.host} />
        ) : null}
        <Icon name="check" className={cx(styles.check, machine.active ? styles.checkVisible : null)} />
      </button>
      {remove ? (
        <IconButton
          icon="delete"
          label={MACHINE_LABELS.removeNamed(machine.label)}
          tooltip={null}
          size={24}
          destructive
          tabIndex={-1}
          className={styles.remove}
          onClick={remove}
        />
      ) : null}
    </div>
  );
}
