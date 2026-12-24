import type { HTMLAttributes } from "react";
import { cx } from "../../lib/cx";
import { TONE_COLORS, type Tone } from "../../theme/colors";
import type { IconName } from "../../theme/icons";
import { Icon } from "../Icon";
import { IconButton } from "../IconButton";
import { TONE_ICONS } from "../Notice/tone-icons";
import { TOAST_LABELS } from "./labels";
import type { ToastAction } from "./store";
import styles from "./Toast.module.css";

export interface ToastProps extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "title"> {
  message: string;
  title?: string;
  icon?: IconName;
  action?: ToastAction;
  tone?: Tone;
  onDismiss?: () => void;
}

export function Toast({ message, title, icon, action, tone, onDismiss, className, ...rest }: ToastProps) {
  const glyph = icon ?? (tone ? TONE_ICONS[tone] : null);
  return (
    <div {...rest} role={tone === "danger" ? "alert" : "status"} className={cx(styles.toast, title && styles.card, className)}>
      {glyph ? <Icon name={glyph} color={tone ? TONE_COLORS[tone].fg : undefined} className={styles.icon} /> : null}
      <div className={styles.content}>
        {title ? <span className={styles.title}>{title}</span> : null}
        <span className={styles.message}>{message}</span>
        {action ? (
          <button
            type="button"
            className={styles.action}
            onClick={() => {
              action.run();
              onDismiss?.();
            }}
          >
            {action.label}
          </button>
        ) : null}
      </div>
      {onDismiss ? (
        <IconButton icon="close" label={TOAST_LABELS.dismiss} variant="round" tooltip={null} onClick={onDismiss} />
      ) : null}
    </div>
  );
}
