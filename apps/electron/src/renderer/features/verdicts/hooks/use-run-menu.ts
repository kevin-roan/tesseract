import { useCallback, useMemo, useState } from "react";
import { useActionMenu, type MenuPoint, type MenuSections } from "../../../components/ActionMenu";
import { VERDICT_ICON } from "../constants";
import { useVerdictDialog } from "../dialog-store";
import { RUN_MENU_LABELS as L } from "../labels";
import { useChatSelection } from "../selection-store";

export interface RunMenuOptions {
  onOpen(id: string): void;
  titleOf(id: string): string | null;
}

/** Right-click menu on a sidebar chat: open it, add it to the selection, start a verdict. */
export function useRunMenu({ onOpen, titleOf }: RunMenuOptions) {
  const menu = useActionMenu();
  const [targetId, setTargetId] = useState<string | null>(null);
  const { selection, toggle } = useChatSelection();
  const openCreate = useVerdictDialog((store) => store.openCreate);

  const openFor = useCallback(
    (id: string, point: MenuPoint) => {
      setTargetId(id);
      menu.openAt(point);
    },
    [menu],
  );

  const sections = useMemo<MenuSections>(() => {
    if (!targetId) return [];
    const id = targetId;
    const inSelection = selection.ids.includes(id);
    const group = inSelection && selection.ids.length > 1 ? selection.ids : null;
    return [
      [{ id: "open", label: L.open, icon: "chat", onSelect: () => onOpen(id) }],
      [
        { id: "select", label: inSelection ? L.deselect : L.select, icon: inSelection ? "minus" : "check", onSelect: () => toggle(id) },
        {
          id: "verdict",
          label: group ? L.verdictSelection(group.length) : L.verdictOne,
          icon: VERDICT_ICON,
          onSelect: () => openCreate(group ?? [id]),
        },
      ],
    ];
  }, [targetId, selection.ids, onOpen, toggle, openCreate]);

  const title = targetId ? titleOf(targetId) : null;
  return { anchor: menu.anchor, close: menu.close, openFor, sections, ariaLabel: title ? L.label(title) : undefined };
}
