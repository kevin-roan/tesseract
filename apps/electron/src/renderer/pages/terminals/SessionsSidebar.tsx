import type { Project } from "@tesseract/protocol";
import { AnimatedList, AnimatedListItem } from "../../components/AnimatedList";
import { IconButton } from "../../components/IconButton";
import { Text } from "../../components/Text";
import type { LauncherConfig } from "../../features/terminals/constants";
import { SIDEBAR_LABELS } from "../../features/terminals/labels";
import type { LaunchRequest, SessionRowModel } from "../../features/terminals/types";
import { LaunchChip } from "./LaunchChip";
import { SessionRow } from "./SessionRow";
import styles from "./SessionsSidebar.module.css";

export interface SessionsSidebarProps {
  rows: readonly SessionRowModel[] | null;
  count: number;
  selectedId: string | null;
  creating: boolean;
  launchers: readonly LauncherConfig[];
  projects?: readonly Project[] | null;
  onSelect(id: string): void;
  onDelete(id: string): void;
  onLaunch(request: LaunchRequest): void;
  onHide?(): void;
}

export function SessionsSidebar({ rows, count, selectedId, creating, launchers, projects, onSelect, onDelete, onLaunch, onHide }: SessionsSidebarProps) {
  return (
    <div className={styles.sidebar}>
      <div className={styles.heading}>
        <Text variant="label">{SIDEBAR_LABELS.title}</Text>
        {count > 0 ? (
          <Text variant="label" color="text-tertiary" tabular>
            {String(count)}
          </Text>
        ) : null}
        {onHide ? <IconButton className={styles.hide} icon="sidebar" label={SIDEBAR_LABELS.hide} size={24} onClick={onHide} /> : null}
      </div>
      <div className={styles.launchers}>
        {launchers.map((launcher) => (
          <LaunchChip
            key={launcher.kind}
            icon={launcher.icon}
            label={launcher.label}
            tooltip={launcher.tooltip}
            disabled={creating}
            projects={projects}
            onLaunch={(projectId) => onLaunch({ kind: launcher.kind, projectId })}
          />
        ))}
      </div>
      {rows && rows.length > 0 ? (
        <div className={styles.list} role="listbox" aria-label={SIDEBAR_LABELS.title}>
          <AnimatedList>
            {rows.map((row) => (
              <AnimatedListItem key={row.id}>
                <SessionRow row={row} selected={row.id === selectedId} onSelect={onSelect} onDelete={onDelete} />
              </AnimatedListItem>
            ))}
          </AnimatedList>
        </div>
      ) : (
        <div className={styles.empty}>
          <Text variant="body" color="text-secondary" center>
            {SIDEBAR_LABELS.empty}
          </Text>
        </div>
      )}
    </div>
  );
}
