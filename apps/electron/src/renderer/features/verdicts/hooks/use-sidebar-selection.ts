import { useCallback, useEffect, useMemo } from "react";
import type { RunClickIntent } from "../../../components/Sidebar";
import { openDialogCount } from "../../../components/DialogShell";
import { useVerdictDialog } from "../dialog-store";
import { SELECTION_LABELS } from "../labels";
import { useChatSelection } from "../selection-store";

export interface SidebarSelection {
  checked: ReadonlySet<string>;
  ids: readonly string[];
  summary: string | null;
  select(id: string, intent: Exclude<RunClickIntent, "open">, ordered: readonly string[]): void;
  clear(): void;
  createVerdict(): void;
}

/** Sidebar multi-selection of chats: Ctrl/Cmd-click, Shift-click within a project, Escape clears. */
export function useSidebarSelection(): SidebarSelection {
  const { selection, toggle, range, clear } = useChatSelection();
  const openCreate = useVerdictDialog((store) => store.openCreate);
  const hasSelection = selection.ids.length > 0;

  useEffect(() => {
    if (!hasSelection) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || openDialogCount() > 0) return;
      clear();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasSelection, clear]);

  const select = useCallback(
    (id: string, intent: Exclude<RunClickIntent, "open">, ordered: readonly string[]) => (intent === "toggle" ? toggle(id) : range(id, ordered)),
    [toggle, range],
  );
  const checked = useMemo(() => new Set(selection.ids), [selection.ids]);
  return {
    checked,
    ids: selection.ids,
    summary: hasSelection ? SELECTION_LABELS.count(selection.ids.length) : null,
    select,
    clear,
    createVerdict: () => openCreate(selection.ids),
  };
}
