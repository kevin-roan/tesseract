import { useCallback, useEffect, useMemo, useState } from "react";

import { useInbox } from "@/features/inbox/hooks/use-inbox";
import { useProjectFrameworks } from "@/features/sandbox/hooks/use-project-frameworks";
import { useActiveSandbox } from "@/features/sandbox/hooks/use-sandbox-client";
import { useAgentRuns, useProjects } from "@/features/sandbox/hooks/use-sandbox-queries";
import { useNow } from "@/hooks/use-now";

import { AGE_REFRESH_MS, CHAT_LIST_LIMIT } from "../utils/constants";
import { CHATS_TAB_COPY, FILTER_LABELS } from "../utils/content";
import {
  buildConversations,
  conversationGroupKey,
  conversationPlace,
  filterConversations,
  groupConversations,
  inChatRange,
  NO_PROJECT_KEY,
  type ConversationFilter,
  type ConversationGrouping,
} from "../utils/conversations";
import { projectLabel, projectNames } from "../utils/sessions";
import { useChatRange } from "./use-chat-range";
import { useSessions } from "./use-sessions";

type ConversationsOptions = {
  /** Called with the picked group, or null when the list shows every project again. */
  onProjectChange?: (projectId: string | null) => void;
};

/** The chat list of the active machine with its search, filters and grouping. */
export function useConversations({ onProjectChange }: ConversationsOptions = {}) {
  const sandbox = useActiveSandbox();
  const { range, setRange, toggleRange, sessionsFilter, runsFilter } = useChatRange();
  const sessions = useSessions({ limit: CHAT_LIST_LIMIT, ...sessionsFilter });
  const runs = useAgentRuns(runsFilter ?? undefined);
  const inbox = useInbox();
  const projects = useProjects();
  const frameworks = useProjectFrameworks();
  const [filter, setFilter] = useState<ConversationFilter>("all");
  const [grouping, setGrouping] = useState<ConversationGrouping>("project");
  const [projectId, setChosenProjectId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const now = useNow(true, AGE_REFRESH_MS);

  const setProjectId = useCallback(
    (id: string | null) => {
      setChosenProjectId(id);
      onProjectChange?.(id);
    },
    [onProjectChange],
  );

  useEffect(() => {
    setFilter("all");
    setGrouping("project");
    setChosenProjectId(null);
    setQuery("");
    setSearching(false);
    setOptionsOpen(false);
    setRange("recent");
  }, [sandbox?.id, setRange]);

  const names = useMemo(() => projectNames(projects.data), [projects.data]);
  const projectName = useCallback((id: string | null) => projectLabel(id, names), [names]);
  const frameworkOf = useCallback((id: string | null) => (id ? frameworks.get(id) : undefined), [frameworks]);
  const history = useMemo(
    () => buildConversations({ sessions: sessions.data, runs: runs.data, inbox: inbox.data?.items }),
    [sessions.data, runs.data, inbox.data],
  );
  const items = useMemo(() => inChatRange(history, range, now), [history, range, now]);
  const visible = useMemo(() => filterConversations(items, { filter, projectId, query, projectName }), [items, filter, projectId, query, projectName]);
  const sections = useMemo(
    () => groupConversations(visible, grouping, projectName, CHATS_TAB_COPY.noProject, now, frameworkOf),
    [visible, grouping, projectName, now, frameworkOf],
  );

  const filters = useMemo(
    () => [
      { value: "all" as ConversationFilter, label: FILTER_LABELS.all, count: items.length },
      { value: "running" as ConversationFilter, label: FILTER_LABELS.running, count: items.filter((item) => item.state === "running").length },
      { value: "attention" as ConversationFilter, label: FILTER_LABELS.attention, count: items.filter((item) => item.attention).length },
    ],
    [items],
  );

  const options = useMemo(() => {
    const groups = new Map(items.map((item) => [conversationGroupKey(item), item]));
    return [
      { id: "group-date", label: CHATS_TAB_COPY.groupDate, selected: grouping === "date", onPress: () => setGrouping("date") },
      { id: "group-project", label: CHATS_TAB_COPY.groupProject, selected: grouping === "project", onPress: () => setGrouping("project") },
      { id: "range-recent", label: CHATS_TAB_COPY.rangeRecent, selected: range === "recent", onPress: () => setRange("recent") },
      { id: "range-all", label: CHATS_TAB_COPY.rangeAll, selected: range === "all", onPress: () => setRange("all") },
      { id: "project-all", label: CHATS_TAB_COPY.allProjects, selected: projectId === null, onPress: () => setProjectId(null) },
      ...[...groups].map(([id, item]) => ({
        id: `project-${id}`,
        label: id === NO_PROJECT_KEY ? CHATS_TAB_COPY.noProject : (conversationPlace(item, projectName) ?? id),
        selected: projectId === id,
        onPress: () => setProjectId(id),
      })),
    ];
  }, [items, grouping, range, setRange, projectId, projectName, setProjectId]);

  const projectChips = useMemo(() => {
    const groups = new Map<string, string>();
    for (const item of items) {
      const id = conversationGroupKey(item);
      if (!groups.has(id)) groups.set(id, id === NO_PROJECT_KEY ? CHATS_TAB_COPY.noProject : (conversationPlace(item, projectName) ?? id));
    }
    return [...groups].map(([id, label]) => ({ id, label }));
  }, [items, projectName]);

  const toggleSearch = useCallback(() => {
    setSearching((open) => !open);
    setQuery("");
  }, []);

  const clear = useCallback(() => {
    setFilter("all");
    setProjectId(null);
    setQuery("");
  }, [setProjectId]);

  return {
    sections,
    items,
    visible,
    empty: history.length === 0,
    onlyOlder: history.length > 0 && items.length === 0,
    range,
    toggleRange,
    loading: sessions.isLoading || runs.isLoading,
    error: sessions.error ?? runs.error,
    refetch: () => {
      void sessions.refetch();
      void runs.refetch();
    },
    projectName,
    now,
    filter,
    filters,
    setFilter,
    query,
    setQuery,
    searching,
    toggleSearch,
    options,
    projectChips,
    projectId,
    setProjectId,
    optionsOpen,
    openOptions: () => setOptionsOpen(true),
    closeOptions: () => setOptionsOpen(false),
    narrowed: projectId !== null || grouping !== "project" || range !== "recent",
    clear,
  };
}
