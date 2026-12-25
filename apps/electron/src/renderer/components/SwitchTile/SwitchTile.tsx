import { cx } from "../../lib/cx";
import type { IconName } from "../../theme/icons";
import { Icon } from "../Icon";
import { Switch } from "../Switch";
import { Text } from "../Text";
import styles from "./SwitchTile.module.css";

export interface SwitchTileProps {
  label: string;
  checked: boolean;
  onChange(checked: boolean): void;
  icon?: IconName;
  className?: string;
}

/** A bordered option with its switch; clicking anywhere on it flips the switch. */
export function SwitchTile({ label, checked, onChange, icon, className }: SwitchTileProps) {
  return (
    <label className={cx(styles.tile, className)} data-checked={checked || undefined}>
      {icon ? <Icon name={icon} /> : null}
      <Text variant="body" className={styles.label}>
        {label}
      </Text>
      <Switch className={styles.switch} label={label} checked={checked} onChange={onChange} />
    </label>
  );
}
