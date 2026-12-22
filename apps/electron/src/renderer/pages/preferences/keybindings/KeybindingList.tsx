import { ActionMenu } from "../../../components/ActionMenu";
import { EmptyState } from "../../../components/EmptyState";
import { SettingsGroup } from "../../../components/PreferenceRows";
import type { RowActions, RowEditMode } from "./hooks/use-keybinding-rows";
import { useRowMenu } from "./hooks/use-row-menu";
import { KeybindingRow } from "./KeybindingRow";
import { KEYBINDINGS_LABELS as L } from "./labels";
import type { KeybindingRowGroup } from "./model/rows";

export interface KeybindingListProps {
  groups: readonly KeybindingRowGroup[];
  editing: { key: string; mode: RowEditMode } | null;
  actions: RowActions;
}

export function KeybindingList({ groups, editing, actions }: KeybindingListProps) {
  const menu = useRowMenu(actions);
  if (groups.length === 0) return <EmptyState icon="keyboard" title={L.empty} message={L.emptyMessage} />;
  return (
    <>
      {groups.map((group) => (
        <SettingsGroup key={group.id} title={group.title}>
          {group.rows.map((row) => (
            <KeybindingRow key={row.key} row={row} editing={editing?.key === row.key ? editing.mode : null} actions={actions} onMenu={menu.toggle} />
          ))}
        </SettingsGroup>
      ))}
      <ActionMenu anchor={menu.anchor} sections={menu.sections} onClose={menu.close} ariaLabel={menu.label} ignoreRef={menu.triggerRef} />
    </>
  );
}
