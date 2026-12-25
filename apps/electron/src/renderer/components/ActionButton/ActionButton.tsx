import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import type { LucideIcon } from "lucide-react";
import { cx } from "../../lib/cx";
import type { IconName } from "../../theme/icons";
import { Icon } from "../Icon";
import { Spinner } from "../Spinner";
import { Tooltip } from "../Tooltip";
import styles from "./ActionButton.module.css";

export type ActionButtonVariant = "primary" | "secondary" | "flat" | "destructive" | "attention" | "link";
export type ActionButtonTone = "danger" | "success" | "claude";
export type ActionButtonSize = "sm" | "md" | "dialog";

export interface ActionButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  label: string;
  variant?: ActionButtonVariant;
  /** Tints a secondary button. */
  tone?: ActionButtonTone;
  size?: ActionButtonSize;
  icon?: IconName | LucideIcon;
  /** A logo shown instead of an icon. */
  mark?: ReactNode;
  busy?: boolean;
  tooltip?: string;
  shortcut?: string;
  block?: boolean;
  muted?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

export function ActionButton({
  label,
  variant = "secondary",
  tone,
  size = "md",
  icon,
  mark,
  busy = false,
  tooltip,
  shortcut,
  block = false,
  muted = false,
  ref,
  className,
  type = "button",
  ...rest
}: ActionButtonProps) {
  const lead = busy ? (
    <Spinner size={14} />
  ) : mark ? (
    mark
  ) : typeof icon === "string" ? (
    <Icon name={icon} />
  ) : icon ? (
    <Icon icon={icon} />
  ) : null;
  const button = (
    <button
      {...rest}
      ref={ref}
      type={type}
      aria-busy={busy || undefined}
      data-variant={variant}
      className={cx(styles.button, styles[variant], tone && styles.tone, tone && styles[`tone-${tone}`], size !== "md" && styles[size], block && styles.block, muted && styles.muted, className)}
    >
      {lead ? (
        <span key={busy ? "busy" : "icon"} className={cx(styles.lead, busy && styles.leadEnter)}>
          {lead}
        </span>
      ) : null}
      <span className={styles.label}>{label}</span>
    </button>
  );
  if (!tooltip && !shortcut) return button;
  return (
    <Tooltip label={tooltip ?? label} shortcut={shortcut}>
      {button}
    </Tooltip>
  );
}
