import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cx } from "../../lib/cx";
import { Text } from "../Text";
import styles from "./Sidebar.module.css";

export interface SidebarItemRowProps {
  name: string;
  indicator: ReactNode;
  indicatorStyle?: CSSProperties;
  label?: string;
  title?: string;
  badges?: ReactNode;
  trailing?: ReactNode;
  actions?: ReactNode;
  selected?: boolean;
  onActivate?: () => void;
  className?: string;
  /** Context-menu handlers (`useContextMenu`) for the whole row. */
  menuHandlers?: Pick<HTMLAttributes<HTMLDivElement>, "onContextMenu" | "onKeyDown" | "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel">;
}

export function SidebarItemRow({
  name,
  indicator,
  indicatorStyle,
  label,
  title,
  badges,
  trailing,
  actions,
  selected = false,
  onActivate,
  className,
  menuHandlers,
}: SidebarItemRowProps) {
  return (
    <div className={cx(styles.sideRow, selected && styles.sideRowSelected, className)} {...menuHandlers}>
      <button
        type="button"
        className={styles.sideMain}
        title={title}
        aria-label={label ?? name}
        aria-current={selected ? "page" : undefined}
        onClick={onActivate}
      >
        <span className={styles.activity} style={indicatorStyle} data-tinted={indicatorStyle ? "" : undefined}>
          {indicator}
        </span>
        <Text variant="label" color="text" className={styles.projectName}>
          {name}
        </Text>
        {badges}
        <span className={styles.spacer} />
        {trailing}
      </button>
      {actions}
    </div>
  );
}
