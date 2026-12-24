import type { ButtonHTMLAttributes, Ref } from "react";
import type { LucideIcon } from "lucide-react";
import { cx } from "../../lib/cx";
import type { IconName } from "../../theme/icons";
import type { Tone } from "../../theme/colors";
import { Icon } from "../Icon";
import { ToneDot } from "../ToneDot";
import { Tooltip, type TooltipPlacement } from "../Tooltip";
import styles from "./IconButton.module.css";

export type IconButtonVariant = "flat" | "bordered" | "round" | "filled" | "elevated";
export type IconButtonSize = 22 | 24 | 28 | 32;

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  icon: IconName | LucideIcon;
  label: string;
  ref?: Ref<HTMLButtonElement>;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  checked?: boolean;
  toggle?: boolean;
  iconSize?: number;
  destructive?: boolean;
  tooltip?: string | null;
  shortcut?: string;
  tooltipPlacement?: TooltipPlacement;
  /** Dot cut into the icon's top corner; say what it means in the label. */
  dot?: Tone | null;
}

export function IconButton({
  icon,
  label,
  variant = "flat",
  size = 28,
  checked = false,
  toggle = false,
  iconSize,
  destructive = false,
  tooltip,
  shortcut,
  tooltipPlacement,
  dot,
  className,
  type = "button",
  ...rest
}: IconButtonProps) {
  const glyph = typeof icon === "string" ? <Icon name={icon} size={iconSize} /> : <Icon icon={icon} size={iconSize} />;
  const button = (
    <button
      {...rest}
      type={type}
      aria-label={label}
      aria-pressed={toggle ? checked : checked || undefined}
      data-checked={checked || undefined}
      className={cx(styles.button, styles[variant], styles[`size${size}`], destructive && styles.danger, className)}
    >
      {dot ? (
        <span className={styles.marked}>
          {glyph}
          <ToneDot tone={dot} size={6} className={styles.dot} />
        </span>
      ) : (
        glyph
      )}
    </button>
  );
  if (tooltip === null) return button;
  return (
    <Tooltip label={tooltip ?? label} shortcut={shortcut} placement={tooltipPlacement}>
      {button}
    </Tooltip>
  );
}
