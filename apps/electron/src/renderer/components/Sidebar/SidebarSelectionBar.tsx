import { rise } from "../../theme/motion";
import { ActionButton } from "../ActionButton";
import type { IconName } from "../../theme/icons";
import { Presence } from "../Presence";
import { Text } from "../Text";
import styles from "./Sidebar.module.css";

export interface SidebarSelectionBarProps {
  /** e.g. "3 selected"; null hides the bar. */
  summary: string | null;
  actionLabel: string;
  actionIcon?: IconName;
  onAction(): void;
  clearLabel: string;
  onClear(): void;
  label?: string;
}

/** Floats at the bottom of the sidebar while rows are multi-selected. */
export function SidebarSelectionBar({ summary, actionLabel, actionIcon, onAction, clearLabel, onClear, label }: SidebarSelectionBarProps) {
  return (
    <Presence show={summary !== null} variants={rise} className={styles.selectionDock}>
      <div className={styles.selectionBar} role="toolbar" aria-label={label}>
        <Text variant="label" color="text" tabular className={styles.selectionCount}>
          {summary}
        </Text>
        <span className={styles.spacer} />
        <ActionButton variant="flat" size="sm" label={clearLabel} onClick={onClear} />
        <ActionButton variant="primary" size="sm" icon={actionIcon} label={actionLabel} onClick={onAction} />
      </div>
    </Presence>
  );
}
