import { useCallback, useMemo, useRef, useState } from "react";
import { useActionMenu, type MenuSections } from "../../../../components/ActionMenu";
import { KEYBINDINGS_LABELS as L } from "../labels";
import type { KeybindingRow } from "../model/rows";
import { whenChoices, whenLabel } from "../model/when";
import type { RowActions } from "./use-keybinding-rows";

export type RowMenuKind = "actions" | "when";

interface OpenMenu {
  kind: RowMenuKind;
  row: KeybindingRow;
}

function whenSections({ row }: OpenMenu, actions: RowActions): MenuSections {
  const current = row.binding?.when ?? "";
  return [
    whenChoices(current).map((when) => ({ id: when, label: whenLabel(when), checked: when === current, onSelect: () => actions.setWhen(row, when) })),
    [{ label: L.custom, onSelect: () => actions.startEdit(row, "when") }],
  ];
}

function actionSections({ row }: OpenMenu, actions: RowActions): MenuSections {
  return [
    [
      { label: L.changeKeys, icon: "keyboard", onSelect: () => actions.startEdit(row, "record") },
      { label: L.typeKeys, icon: "rename", onSelect: () => actions.startEdit(row, "text") },
      ...(row.binding ? [{ label: L.addAnother, icon: "add" as const, onSelect: () => actions.addFor(row.id) }] : []),
    ],
    [
      ...(row.changed ? [{ label: L.resetCommand, icon: "revert" as const, onSelect: () => actions.reset(row) }] : []),
      ...(row.binding ? [{ label: L.remove, icon: "delete" as const, danger: true, onSelect: () => actions.remove(row) }] : []),
    ],
  ];
}

/** One menu shared by every row, opened below the button that asked for it. */
export function useRowMenu(actions: RowActions) {
  const { anchor, openBelow, close } = useActionMenu();
  const triggerRef = useRef<HTMLElement | null>(null);
  const [target, setTarget] = useState<OpenMenu | null>(null);
  const openTrigger = anchor ? triggerRef.current : null;

  const toggle = useCallback(
    (kind: RowMenuKind, row: KeybindingRow, trigger: HTMLElement) => {
      if (openTrigger === trigger) return close();
      triggerRef.current = trigger;
      setTarget({ kind, row });
      openBelow(trigger);
    },
    [close, openBelow, openTrigger],
  );

  const sections = useMemo<MenuSections>(() => {
    if (!target) return [];
    return target.kind === "when" ? whenSections(target, actions) : actionSections(target, actions);
  }, [actions, target]);

  return { anchor, sections, close, toggle, triggerRef, label: target ? (target.kind === "when" ? L.when : L.actions(target.row.title)) : undefined };
}
