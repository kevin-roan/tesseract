import { useRef, type AriaRole, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cx } from "../../lib/cx";
import type { SemanticColor } from "../../theme/colors";
import type { IconName } from "../../theme/icons";
import { Icon } from "../Icon";
import { OverlayScrollbar } from "../OverlayScrollbar";
import styles from "./MenuPanel.module.css";

export interface MenuPanelProps {
  children: ReactNode;
  role?: AriaRole;
  ariaLabel?: string;
  className?: string;
  bodyClassName?: string;
}

export function MenuPanel({ children, role = "menu", ariaLabel, className, bodyClassName }: MenuPanelProps) {
  return (
    <div role={role} aria-label={ariaLabel} className={cx(styles.panel, className)}>
      <MenuBody className={bodyClassName}>{children}</MenuBody>
    </div>
  );
}

export interface MenuBodyProps {
  children: ReactNode;
  className?: string;
}

export function MenuBody({ children, className }: MenuBodyProps) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <>
      <div ref={ref} className={cx(styles.body, className)}>
        {children}
      </div>
      <OverlayScrollbar target={ref} />
    </>
  );
}

export interface MenuItemProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  label: string;
  icon?: IconName;
  /** Overrides the icon's secondary ink. */
  iconColor?: SemanticColor;
  danger?: boolean;
  selected?: boolean;
  showCheck?: boolean;
  /** Leading checkbox for menus that pick several entries. */
  checkbox?: boolean;
  /** The label names a project or account: blank in incognito. */
  redact?: boolean;
  /** Muted text after the label. */
  meta?: string | null;
  redactMeta?: boolean;
}

export function MenuItem({
  label,
  icon,
  iconColor,
  danger = false,
  selected = false,
  showCheck = false,
  checkbox = false,
  className,
  type = "button",
  role = checkbox ? "menuitemcheckbox" : "menuitem",
  redact = false,
  meta,
  redactMeta = false,
  ...rest
}: MenuItemProps) {
  return (
    <button
      {...rest}
      type={type}
      role={role}
      aria-checked={checkbox ? selected : undefined}
      tabIndex={-1}
      data-selected={selected || undefined}
      data-danger={danger || undefined}
      className={cx(styles.item, className)}
    >
      {checkbox ? (
        <span className={styles.checkbox}>
          <Icon name="check" size={12} className={cx(styles.check, selected ? styles.checkVisible : null)} />
        </span>
      ) : null}
      {icon ? <Icon name={icon} color={iconColor} className={styles.itemIcon} /> : null}
      <span className={styles.itemLabel} data-private={redact ? "" : undefined}>
        {label}
      </span>
      {meta ? (
        <span className={styles.itemMeta} data-private={redactMeta ? "" : undefined}>
          {meta}
        </span>
      ) : null}
      {showCheck ? <Icon name="check" className={cx(styles.check, selected ? styles.checkVisible : null)} /> : null}
    </button>
  );
}

export function MenuSeparator() {
  return <div role="separator" className={styles.separator} />;
}
