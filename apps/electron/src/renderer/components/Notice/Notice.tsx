import { cssVar, TONE_COLORS, type Tone } from "../../theme/colors";
import type { IconName } from "../../theme/icons";
import { cx } from "../../lib/cx";
import { Icon } from "../Icon";
import { IconButton } from "../IconButton";
import { Text } from "../Text";
import { NOTICE_LABELS } from "./labels";
import { TONE_ICONS } from "./tone-icons";
import styles from "./Notice.module.css";

export type NoticeVariant = "outline" | "filled";

export interface NoticeProps {
  message: string;
  title?: string;
  tone?: Tone;
  icon?: IconName;
  actionLabel?: string;
  onAction?: () => void;
  /** Adds a close button. */
  onDismiss?: () => void;
  dismissLabel?: string;
  /** `filled` washes the notice in its tone, the mobile app's look. */
  variant?: NoticeVariant;
  /** Keeps the action of a `filled` notice beside its message, for tight places. */
  inline?: boolean;
  floating?: boolean;
  className?: string;
}

export function Notice({
  message,
  title,
  tone = "neutral",
  icon,
  actionLabel,
  onAction,
  onDismiss,
  dismissLabel = NOTICE_LABELS.dismiss,
  variant = "outline",
  inline = false,
  floating = false,
  className,
}: NoticeProps) {
  const { fg, bg } = TONE_COLORS[tone];
  const color = cssVar(fg);
  const filled = variant === "filled";
  const stacked = filled && !inline;
  const action =
    actionLabel && onAction ? (
      <button type="button" className={styles.action} style={{ color }} onClick={onAction}>
        {actionLabel}
      </button>
    ) : null;
  return (
    <div
      className={cx(styles.notice, filled && styles.filled, filled && inline && styles.inline, floating && styles.floating, className)}
      style={filled ? { background: cssVar(bg) } : undefined}
      role={tone === "danger" ? "alert" : "status"}
    >
      <span className={styles.icon} style={{ color }}>
        <Icon name={icon ?? TONE_ICONS[tone]} />
      </span>
      <div className={styles.body}>
        {title ? (
          <span className={styles.title} style={filled ? undefined : { color }}>
            {title}
          </span>
        ) : null}
        <Text variant="bodySmall" color={filled && !title ? "text" : "text-secondary"} wrap lines={null} selectable={filled}>
          {message}
        </Text>
        {stacked ? action : null}
      </div>
      {stacked ? null : action}
      {onDismiss ? <IconButton icon="close" label={dismissLabel} size={24} className={styles.dismiss} onClick={onDismiss} /> : null}
    </div>
  );
}
