import type { HTMLAttributes } from "react";
import { cx } from "../../lib/cx";
import { TONE_COLORS, type Tone } from "../../theme/colors";
import { Icon } from "../Icon";
import { IconButton } from "../IconButton";
import { TONE_ICONS } from "../Notice/tone-icons";
import { TOAST_LABELS } from "./labels";
import type { ToastAction } from "./store";
import styles from "./Toast.module.css";

export interface ToastProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  message: string;
  action?: ToastAction;
  tone?: Tone;
  onDismiss?: () => void;
}

export function Toast({ message, action, tone, onDismiss, className, ...rest }: ToastProps) {
  return (
    <div {...rest} role={tone === "danger" ? "alert" : "status"} className={cx(styles.toast, className)}>
      {tone ? <Icon name={TONE_ICONS[tone]} color={TONE_COLORS[tone].fg} className={styles.icon} /> : null}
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
      {onDismiss ? (
        <IconButton icon="close" label={TOAST_LABELS.dismiss} variant="round" tooltip={null} onClick={onDismiss} />
      ) : null}
    </div>
  );
}
