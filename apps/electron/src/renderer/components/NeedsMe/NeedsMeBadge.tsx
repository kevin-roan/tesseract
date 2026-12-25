import { cx } from "../../lib/cx";
import { Icon } from "../Icon";
import { Tooltip } from "../Tooltip";
import { NEEDS_ME } from "./constants";
import { NEEDS_ME_LABELS as L } from "./labels";
import styles from "./NeedsMe.module.css";

/** Marks a chat in a list as one the user still wants to check. */
export function NeedsMeBadge({ className }: { className?: string }) {
  return (
    <Tooltip label={L.label} placement="top">
      <span className={cx(styles.badge, className)}>
        <Icon name="needs-me" size={NEEDS_ME.badgeIcon} label={L.label} />
      </span>
    </Tooltip>
  );
}
