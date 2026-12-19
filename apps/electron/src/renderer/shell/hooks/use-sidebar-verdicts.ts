import { useCallback } from "react";
import type { SidebarProjectItem, SidebarRunItem } from "../../components/Sidebar";
import { useWorkspaceRuns } from "../../features/projects/hooks/use-workspace";
import { useVerdictDialog } from "../../features/verdicts/dialog-store";
import { useRunMenu } from "../../features/verdicts/hooks/use-run-menu";
import { useSidebarSelection } from "../../features/verdicts/hooks/use-sidebar-selection";
import { useActiveVerdictCount } from "../../features/verdicts/hooks/use-verdicts";
import { runningChatIds } from "../../features/verdicts/model";

/** Sidebar side of verdicts: the chat multi-selection, the chat context menu and the active count. */
export function useSidebarVerdicts(items: readonly SidebarProjectItem[], onOpenRun: (id: string) => void, recent: readonly SidebarRunItem[] = []) {
  const runs = useWorkspaceRuns();
  const selection = useSidebarSelection();
  const openCreate = useVerdictDialog((store) => store.openCreate);
  const titleOf = useCallback((id: string) => [...items.flatMap((item) => item.runs), ...recent].find((run) => run.id === id)?.title ?? null, [items, recent]);
  const runMenu = useRunMenu({ onOpen: onOpenRun, titleOf });
  const forRunning = useCallback((projectId: string) => openCreate(runningChatIds(runs, projectId)), [runs, openCreate]);
  const runningIn = useCallback((projectId: string) => items.find((item) => item.id === projectId)?.running ?? 0, [items]);
  return { selection, runMenu, forRunning, runningIn, activeCount: useActiveVerdictCount() };
}
