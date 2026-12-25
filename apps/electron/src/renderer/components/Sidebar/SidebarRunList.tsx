import type { MenuPoint } from "../ActionMenu";
import { AnimatedList, AnimatedListItem } from "../AnimatedList";
import { Text } from "../Text";
import { SIDEBAR_LABELS } from "./labels";
import { runClickIntent, type RunClickIntent, type SidebarRunItem } from "./model";
import { SidebarRunRow } from "./SidebarRunRow";
import styles from "./Sidebar.module.css";

export interface SidebarRunListProps {
  runs: readonly SidebarRunItem[];
  onOpenRun?: (id: string) => void;
  /** Ctrl/Cmd or Shift-click; `ordered` is this list's run ids, for ranges. */
  onSelectRun?: (id: string, intent: Exclude<RunClickIntent, "open">, ordered: readonly string[]) => void;
  onRunMenu?: (id: string, point: MenuPoint) => void;
  checked?: ReadonlySet<string>;
  emptyLabel?: string;
}

export function SidebarRunList({ runs, onOpenRun, onSelectRun, onRunMenu, checked, emptyLabel = SIDEBAR_LABELS.noRuns }: SidebarRunListProps) {
  if (runs.length === 0) {
    return (
      <div className={styles.runList}>
        <Text variant="caption" color="text-tertiary" className={styles.noRuns}>
          {emptyLabel}
        </Text>
      </div>
    );
  }
  const ordered = runs.map((run) => run.id);
  return (
    <AnimatedList gap={1} className={styles.runList}>
      {runs.map((run) => (
        <AnimatedListItem key={run.id}>
          <SidebarRunRow
            title={run.title}
            tone={run.tone}
            running={run.running}
            unseen={run.unseen}
            needsMe={run.needsMe}
            fork={run.fork}
            time={run.time}
            projectName={run.projectName}
            projectTint={run.projectTint}
            projectColor={run.projectColor}
            checked={checked?.has(run.id) ?? false}
            onMenu={onRunMenu ? (point) => onRunMenu(run.id, point) : undefined}
            onClick={(event) => {
              const intent = runClickIntent(event);
              if (intent !== "open" && onSelectRun) {
                event.preventDefault();
                onSelectRun(run.id, intent, ordered);
              } else onOpenRun?.(run.id);
            }}
          />
        </AnimatedListItem>
      ))}
    </AnimatedList>
  );
}
