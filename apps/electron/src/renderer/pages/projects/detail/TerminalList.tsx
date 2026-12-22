import { Icon } from "../../../components/Icon";
import { IconButton } from "../../../components/IconButton";
import { PANEL_LABELS } from "../../../features/terminals/labels";
import { kindIcon } from "../../../features/terminals/model";
import type { PanelGroup, PanelTab } from "../../../features/terminals/panel-model";
import styles from "./TerminalDock.module.css";

export interface TerminalListProps {
  groups: readonly PanelGroup[];
  activeId: string | null;
  activeGroupId: string | null;
  onSelect(id: string): void;
  onClose(id: string): void;
}

export function TerminalList({ groups, activeId, activeGroupId, onSelect, onClose }: TerminalListProps) {
  return (
    <div className={styles.list} role="tablist" aria-orientation="vertical" aria-label={PANEL_LABELS.tabs}>
      {groups.map((group) =>
        group.tabs.length > 1 ? (
          <div key={group.id} role="group" aria-label={groupLabel(group)} className={styles.group}>
            <button
              type="button"
              className={styles.groupHeader}
              data-active={group.id === activeGroupId || undefined}
              onClick={() => onSelect(group.tabs[0]?.id ?? group.id)}
            >
              <Icon name={group.split === "row" ? "splitRight" : "splitDown"} size={13} />
              <span className={styles.rowLabel}>{groupLabel(group)}</span>
              <span className={styles.count}>{group.tabs.length}</span>
            </button>
            {group.tabs.map((tab) => (
              <TerminalRow key={tab.id} tab={tab} nested selected={tab.id === activeId} onSelect={onSelect} onClose={onClose} />
            ))}
          </div>
        ) : (
          group.tabs.map((tab) => <TerminalRow key={tab.id} tab={tab} selected={tab.id === activeId} onSelect={onSelect} onClose={onClose} />)
        ),
      )}
    </div>
  );
}

interface TerminalRowProps {
  tab: PanelTab;
  selected: boolean;
  nested?: boolean;
  onSelect(id: string): void;
  onClose(id: string): void;
}

function TerminalRow({ tab, selected, nested = false, onSelect, onClose }: TerminalRowProps) {
  return (
    <div className={styles.row} data-selected={selected || undefined} data-nested={nested || undefined}>
      <button type="button" role="tab" aria-selected={selected} className={styles.rowButton} onClick={() => onSelect(tab.id)}>
        <Icon name={kindIcon(tab.kind)} size={13} />
        <span className={styles.rowLabel}>{tab.label}</span>
      </button>
      <IconButton icon="close" label={PANEL_LABELS.closeTab(tab.label)} size={22} iconSize={12} className={styles.rowClose} onClick={() => onClose(tab.id)} />
    </div>
  );
}

const groupLabel = (group: PanelGroup) => (group.split === "row" ? PANEL_LABELS.split : PANEL_LABELS.stacked);
