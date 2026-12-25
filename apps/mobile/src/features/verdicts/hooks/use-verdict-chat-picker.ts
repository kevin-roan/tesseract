import { useCallback, useMemo, useState } from "react";
import { Keyboard } from "react-native";
import { LIMITS } from "@tesseract/protocol";

import type { useConversations } from "@/features/chats/hooks/use-conversations";
import { conversationAge, conversationDetail } from "@/features/chats/utils/describe";
import type { ForkOrigin } from "@/features/chats/utils/forks";

import { VERDICT_PICKER_COPY } from "../utils/content";
import { ALL_PROJECTS_ID, filterPickable, pickerProjects, type PickerFilters } from "../utils/picker";

export type PickableChat = {
  runId: string;
  title: string;
  /** Null while the list shows one project. */
  place: string | null;
  fork: ForkOrigin | null;
  meta: string;
  selected: boolean;
  disabled: boolean;
};

type ChatPickerOptions = {
  conversations: ReturnType<typeof useConversations>;
  runIds: readonly string[];
  /** The project the list opens filtered to; null opens with every project. */
  initialProject: string | null;
  onToggle: (runId: string) => void;
};

const NO_FILTERS: PickerFilters = { status: "all", project: null, query: "" };

/** Picks the chats a new verdict watches, without going through the chat list. */
export function useVerdictChatPicker({ conversations, runIds, initialProject, onToggle }: ChatPickerOptions) {
  const [visible, setVisible] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [filters, setFilters] = useState<PickerFilters>(NO_FILTERS);
  const { items, range, toggleRange, projectName, now, loading, error, refetch } = conversations;

  const { chats: matches, statuses } = useMemo(() => filterPickable(items, filters, projectName), [items, filters, projectName]);
  const projects = useMemo(() => pickerProjects(items, projectName), [items, projectName]);

  const chats = useMemo<PickableChat[]>(() => {
    const full = runIds.length >= LIMITS.maxVerdictChats;
    return matches.map((item) => {
      const selected = runIds.includes(item.runId);
      return {
        runId: item.runId,
        title: item.title,
        place: filters.project === null ? conversationDetail(item, projectName) : null,
        fork: item.fork,
        meta: item.state === "running" ? VERDICT_PICKER_COPY.running : conversationAge(item, now),
        selected,
        disabled: full && !selected,
      };
    });
  }, [matches, filters.project, projectName, now, runIds]);

  const patch = useCallback((change: Partial<PickerFilters>) => setFilters((current) => ({ ...current, ...change })), []);
  const setQuery = useCallback((query: string) => patch({ query }), [patch]);
  const setStatus = useCallback((status: PickerFilters["status"]) => patch({ status }), [patch]);
  const selectProject = useCallback((id: string) => patch({ project: id === ALL_PROJECTS_ID ? null : id }), [patch]);
  const openProjects = useCallback(() => {
    Keyboard.dismiss();
    setProjectsOpen(true);
  }, []);
  const closeProjects = useCallback(() => setProjectsOpen(false), []);

  const open = useCallback(() => {
    setFilters({ ...NO_FILTERS, project: initialProject });
    setVisible(true);
  }, [initialProject]);
  const close = useCallback(() => setVisible(false), []);

  const projectItems = useMemo(
    () => [
      { id: ALL_PROJECTS_ID, label: VERDICT_PICKER_COPY.allProjects, selected: filters.project === null },
      ...projects.map((project) => ({ ...project, selected: project.id === filters.project })),
    ],
    [projects, filters.project],
  );
  const narrowed = filters.status !== "all" || filters.project !== null || filters.query.trim() !== "";

  return {
    visible,
    open,
    close,
    chats,
    count: runIds.length,
    range,
    toggleRange,
    toggle: onToggle,
    query: filters.query,
    setQuery,
    status: filters.status,
    statuses,
    setStatus,
    project: {
      label: projectItems.find((item) => item.selected)?.label ?? VERDICT_PICKER_COPY.allProjects,
      active: filters.project !== null,
      available: projects.length > 1,
      items: projectItems,
      visible: projectsOpen,
      open: openProjects,
      close: closeProjects,
      select: selectProject,
    },
    loading,
    failed: Boolean(error),
    retry: refetch,
    emptyTitle: narrowed ? VERDICT_PICKER_COPY.noMatch : VERDICT_PICKER_COPY.empty,
    emptyMessage: narrowed ? VERDICT_PICKER_COPY.noMatchMessage : VERDICT_PICKER_COPY.emptyMessage,
  };
}

export type VerdictChatPickerState = ReturnType<typeof useVerdictChatPicker>;
