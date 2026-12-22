import { useMemo, useRef } from "react";
import { ActionMenu, useActionMenu, type MenuSections } from "../../components/ActionMenu";
import { openConversationSearch } from "../../app/palette";
import { useShortcutKeys } from "../../app/shortcuts";
import { IconButton } from "../../components/IconButton";
import { ALL_PROJECTS_KEY, NO_PROJECT_KEY } from "../../features/agents/constants";
import { useAgentRuns, useArchivedRuns } from "../../features/agents/hooks/use-agent-runs";
import { useRunActions } from "../../features/agents/hooks/use-run-actions";
import { LIST_LABELS, MANAGE_LABELS } from "../../features/agents/labels";
import { bulkActions } from "../../features/agents/model";
import { useAgentsUi } from "../../features/agents/store";
import styles from "./AgentsPage.module.css";

export function HeaderActions() {
  const ui = useAgentsUi();
  const shortcut = useShortcutKeys();
  const archivedView = ui.filter === "archived";
  const { runs } = useAgentRuns();
  const archived = useArchivedRuns(archivedView);
  const actions = useRunActions();
  const manageMenu = useActionMenu();
  const manageRef = useRef<HTMLSpanElement | null>(null);

  const openNew = () => {
    const open = ui.view === "conversation" ? runs?.find((run) => run.id === ui.selectedRunId) : undefined;
    if (open) ui.openNew({ projectId: open.projectId ?? NO_PROJECT_KEY });
    else ui.openNew();
  };

  const sections = useMemo<MenuSections>(() => {
    if (ui.projectFilter !== ALL_PROJECTS_KEY) return [];
    const available = bulkActions(runs, archived.runs, archivedView);
    if (available.includes("empty_archive"))
      return [[{ id: "empty", label: MANAGE_LABELS.emptyArchive, danger: true, onSelect: () => actions.requestEmptyArchive(archived.runs) }]];
    if (available.length === 0) return [];
    return [
      [{ id: "archive-all", label: MANAGE_LABELS.archiveAll, onSelect: () => void actions.archiveAllFinished(runs) }],
      [{ id: "delete-all", label: MANAGE_LABELS.deleteAll, danger: true, onSelect: () => actions.requestDeleteAllFinished(runs) }],
    ];
  }, [runs, archived.runs, archivedView, actions, ui.projectFilter]);

  return (
    <div className={styles.headerActions}>
      <IconButton icon="search" label={LIST_LABELS.searchToggle} shortcut={shortcut("conversationSearch")} onClick={() => openConversationSearch()} />
      <span ref={manageRef} className={styles.anchor}>
        <IconButton
          icon="more"
          label={MANAGE_LABELS.more}
          aria-haspopup="menu"
          aria-expanded={manageMenu.open}
          checked={manageMenu.open}
          disabled={sections.length === 0}
          onClick={(event) => (manageMenu.open ? manageMenu.close() : manageMenu.openBelow(event.currentTarget))}
        />
      </span>
      <ActionMenu anchor={manageMenu.anchor} sections={sections} onClose={manageMenu.close} ariaLabel={MANAGE_LABELS.more} ignoreRef={manageRef} />
      <IconButton icon="compose" label={LIST_LABELS.new} shortcut={shortcut("newConversation")} onClick={openNew} />
    </div>
  );
}
