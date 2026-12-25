import type { ReactNode } from "react";
import { tintStyle } from "../../features/agents/tints";
import { cx } from "../../lib/cx";
import { useContextMenu, type MenuPoint } from "../ActionMenu";
import { Icon } from "../Icon";
import { IconButton } from "../IconButton";
import { ProjectLogo } from "../ProjectLogo";
import { Spinner } from "../Spinner";
import { SIDEBAR } from "./constants";
import { SIDEBAR_LABELS } from "./labels";
import { SidebarCount } from "./SidebarCount";
import { SidebarItemRow } from "./SidebarItemRow";
import styles from "./Sidebar.module.css";

export interface SidebarProjectRowProps {
  name: string;
  logo?: string | null;
  tint?: number | null;
  color?: string | null;
  unassigned?: boolean;
  confidential?: boolean;
  running?: number;
  expanded?: boolean;
  onOpen?: () => void;
  onNew?: () => void;
  onToggle?: () => void;
  /** Right-click, long-press or the menu key: project actions (rename, remove). */
  onMenu?: (point: MenuPoint) => void;
  children?: ReactNode;
  className?: string;
}

export function SidebarProjectRow({
  name,
  logo = null,
  tint = null,
  color = null,
  unassigned = false,
  confidential = false,
  running = 0,
  expanded = false,
  onOpen,
  onNew,
  onToggle,
  onMenu,
  children,
  className,
}: SidebarProjectRowProps) {
  const menu = useContextMenu((point) => onMenu?.(point), { disabled: !onMenu });
  const indicatorStyle = unassigned || running > 0 ? undefined : tintStyle(tint, color);
  return (
    <div className={cx(styles.projectEntry, className)} data-expanded={expanded || undefined}>
      <SidebarItemRow
        menuHandlers={menu}
        name={name}
        title={unassigned ? undefined : SIDEBAR_LABELS.openProject(name)}
        label={unassigned ? name : SIDEBAR_LABELS.openProject(name)}
        onActivate={unassigned ? onToggle : onOpen}
        indicatorStyle={indicatorStyle}
        indicator={
          running > 0 ? (
            <Spinner size={SIDEBAR.projectIndicatorSpinner} className={styles.activitySpinner} />
          ) : (
            unassigned ? <Icon name="agents" /> : <ProjectLogo slug={logo} />
          )
        }
        badges={
          confidential ? (
            <span className={styles.lock} title={SIDEBAR_LABELS.confidential}>
              <Icon name="confidential" color="text-tertiary" label={SIDEBAR_LABELS.confidential} />
            </span>
          ) : null
        }
        trailing={<SidebarCount count={running} title={SIDEBAR_LABELS.running(running)} className={styles.runningCount} />}
        actions={
          <>
            {onNew ? (
              <IconButton icon="add" label={SIDEBAR_LABELS.newInProject(name)} size={22} className={styles.rowAction} onClick={onNew} />
            ) : null}
            {onToggle ? (
              <IconButton
                icon="caret-right"
                label={expanded ? SIDEBAR_LABELS.collapse : SIDEBAR_LABELS.expand}
                size={22}
                aria-expanded={expanded}
                className={cx(styles.rowAction, styles.chevron, expanded && styles.chevronOpen)}
                onClick={onToggle}
              />
            ) : null}
          </>
        }
      />
      <div className={styles.collapse} data-open={expanded || undefined} inert={!expanded}>
        <div className={styles.collapseInner}>{children}</div>
      </div>
    </div>
  );
}
