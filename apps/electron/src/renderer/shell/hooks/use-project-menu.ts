import type { Project } from "@tesseract/protocol";
import { useCallback, useMemo, useState } from "react";
import { useLocation } from "react-router";
import { ROUTE } from "../../../shared/routes";
import { useNavigateTo } from "../../app/navigation";
import { useActionMenu, type MenuPoint, type MenuSections } from "../../components/ActionMenu";
import { PROJECTS_ICONS } from "../../features/projects/constants";
import { useHideProject } from "../../features/projects/hooks/use-hide-project";
import { useRemoveProject } from "../../features/projects/hooks/use-remove-project";
import { HIDE_LABELS } from "../../features/projects/labels";
import { VERDICT_ICON } from "../../features/verdicts/constants";
import { RUN_MENU_LABELS } from "../../features/verdicts/labels";
import { SHELL_LABELS } from "../labels";

const LABELS = SHELL_LABELS.projectMenu;

interface Options {
  projects: readonly Project[];
  online: boolean;
  onOpen(id: string): void;
  onNewConversation(id: string): void;
  /** Starts a verdict over the project's running chats; offered only while some run. */
  onVerdict?: (id: string) => void;
  runningIn?: (id: string) => number;
}

/** Right-click menu on a sidebar project: open, new conversation, rename, hide, remove. */
export function useProjectMenu({ projects, online, onOpen, onNewConversation, onVerdict, runningIn }: Options) {
  const menu = useActionMenu();
  const navigateTo = useNavigateTo();
  const { pathname } = useLocation();
  const [targetId, setTargetId] = useState<string | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  /** Kept after the project leaves the list so closing dialogs can animate out. */
  const [held, setHeld] = useState<Project | null>(null);
  const target = projects.find((project) => project.id === targetId) ?? (held?.id === targetId ? held : null);

  const onRemoved = useCallback(
    (project: Project) => {
      const viewing = [ROUTE.page("projects", project.id), ROUTE.page("projects", encodeURIComponent(project.id))];
      if (viewing.some((path) => pathname === path || pathname.startsWith(`${path}/`))) navigateTo("projects");
    },
    [navigateTo, pathname],
  );
  const removal = useRemoveProject(target, onRemoved);
  const hideProject = useHideProject();

  const openFor = useCallback(
    (id: string, point: MenuPoint) => {
      const project = projects.find((entry) => entry.id === id);
      if (!project) return;
      setTargetId(id);
      setHeld(project);
      menu.openAt(point);
    },
    [menu, projects],
  );

  const sections = useMemo<MenuSections>(() => {
    if (!target) return [];
    const id = target.id;
    return [
      [
        { id: "open", label: LABELS.open, icon: PROJECTS_ICONS.project, onSelect: () => onOpen(id) },
        { id: "new", label: LABELS.newConversation, icon: "compose", onSelect: () => onNewConversation(id) },
        ...(onVerdict && (runningIn?.(id) ?? 0) > 0
          ? [{ id: "verdict", label: RUN_MENU_LABELS.verdictRunning, icon: VERDICT_ICON, onSelect: () => onVerdict(id) }]
          : []),
      ],
      [
        { id: "rename", label: LABELS.rename, icon: PROJECTS_ICONS.rename, disabled: !online, onSelect: () => setRenameOpen(true) },
        { id: "color", label: LABELS.color, icon: PROJECTS_ICONS.color, disabled: !online, onSelect: () => setColorOpen(true) },
        { id: "hide", label: HIDE_LABELS.hide, icon: PROJECTS_ICONS.hide, disabled: !online, onSelect: () => void hideProject(target, true) },
      ],
      [
        {
          id: "remove",
          label: target.runtime === "host" ? LABELS.remove : LABELS.delete,
          icon: PROJECTS_ICONS.delete,
          danger: true,
          disabled: !online || removal.checking,
          onSelect: () => void removal.start(target),
        },
      ],
    ];
  }, [target, online, onOpen, onNewConversation, onVerdict, runningIn, removal, hideProject]);

  return {
    anchor: menu.anchor,
    close: menu.close,
    openFor,
    sections,
    ariaLabel: target ? LABELS.label(target.name || target.id) : undefined,
    target,
    renameOpen,
    closeRename: useCallback(() => setRenameOpen(false), []),
    colorOpen,
    closeColor: useCallback(() => setColorOpen(false), []),
    removal,
  };
}
