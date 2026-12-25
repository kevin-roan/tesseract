import { cx } from "../../lib/cx";
import { Icon } from "../Icon";
import { NEEDS_ME } from "./constants";
import { NEEDS_ME_LABELS as L } from "./labels";
import styles from "./NeedsMe.module.css";

/** Marks a chat in a list as one the user still wants to check. */
export function NeedsMeBadge({ className }: { className?: string }) {
  return (
    <span className={cx(styles.badge, className)}>
      <Icon name="success" size={NEEDS_ME.badgeIcon} />
      {L.label}
    </span>
  );
}
