import { CircleAlert, CircleCheck, CircleX, type LucideIcon } from "lucide-react";
import type { MouseEvent } from "react";
import { tintStyle } from "../../features/agents/tints";
import { cx } from "../../lib/cx";
import type { Tone } from "../../theme/colors";
import { useContextMenu, type MenuPoint } from "../ActionMenu";
import { ForkedFrom, forkText, type ForkOrigin } from "../ForkedFrom";
import { Icon } from "../Icon";
import { NEEDS_ME, NEEDS_ME_LABELS } from "../NeedsMe";
import { Spinner } from "../Spinner";
import { Text } from "../Text";
import { SIDEBAR } from "./constants";
import styles from "./Sidebar.module.css";

export interface SidebarRunRowProps {
  title: string;
  tone?: Tone;
  running?: boolean;
  /** Finished and not opened yet. */
  unseen?: boolean;
  /** Marked by the user to check later. */
  needsMe?: boolean;
  /** Where a forked chat came from. */
  fork?: ForkOrigin | null;
  time?: string;
  projectName?: string | null;
  projectTint?: number | null;
  projectColor?: string | null;
  /** Part of the multi-selection (distinct from the open page). */
  checked?: boolean;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  /** Right-click, long-press or the menu key. */
  onMenu?: (point: MenuPoint) => void;
  className?: string;
}

const DONE: Partial<Record<Tone, { icon: LucideIcon; className: string }>> = {
  success: { icon: CircleCheck, className: "doneSuccess" },
  danger: { icon: CircleX, className: "doneDanger" },
  warning: { icon: CircleAlert, className: "doneWarning" },
};

export function SidebarRunRow({
  title,
  tone = "neutral",
  running = false,
  unseen = false,
  needsMe = false,
  fork,
  time,
  projectName = null,
  projectTint = null,
  projectColor = null,
  checked = false,
  onClick,
  onMenu,
  className,
}: SidebarRunRowProps) {
  const done = running ? undefined : DONE[tone];
  const menu = useContextMenu((point) => onMenu?.(point), { disabled: !onMenu });
  const dotStyle = tintStyle(projectTint, projectColor);
  const tooltip = [projectName ? `${projectName} · ${title}` : title, fork ? forkText(fork) : null].filter(Boolean).join("\n");
  return (
    <button
      type="button"
      className={cx(styles.runRow, fork && styles.forkRow, running && styles.running, unseen && styles.unseen, needsMe && styles.runNeedsMe, checked && styles.runChecked, className)}
      title={tooltip}
      aria-pressed={checked || undefined}
      data-checked={checked || undefined}
      onClick={onClick}
      {...menu}
    >
      <span className={styles.runIndicator}>
        {running ? (
          <Spinner size={SIDEBAR.runIndicatorSpinner} className={styles.runSpinner} />
        ) : done ? (
          <Icon icon={done.icon} size={SIDEBAR.runIndicatorIcon} className={styles[done.className]} />
        ) : (
          <span className={styles.runRing} />
        )}
      </span>
      <span className={styles.runText}>
        <Text variant="bodySmall" color="text-secondary" className={styles.runTitle}>
          {title}
        </Text>
        <ForkedFrom fork={fork} />
      </span>
      {dotStyle ? <span className={styles.runProjectDot} style={dotStyle} aria-hidden /> : null}
      {needsMe ? <Icon name="needs-me" size={NEEDS_ME.sidebarIcon} label={NEEDS_ME_LABELS.label} className={styles.runMark} /> : null}
      {checked ? (
        <span className={styles.runCheck}>
          <Icon name="check" size={SIDEBAR.runCheckIcon} />
        </span>
      ) : time ? (
        <Text variant="caption" color="text-tertiary" className={styles.runTime}>
          {time}
        </Text>
      ) : null}
    </button>
  );
}
