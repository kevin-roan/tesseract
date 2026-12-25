import { useCallback, useMemo, useState } from "react";
import { router } from "expo-router";
import type { InboxItem } from "@tesseract/protocol";

import type { HeaderAction } from "@/components/ui/header";
import { useChatNavigation } from "@/features/chats/hooks/use-chat-navigation";
import { useForkOrigin } from "@/features/chats/hooks/use-fork-origin";
import { useSessions } from "@/features/chats/hooks/use-sessions";
import { CHAT_LIST_LIMIT } from "@/features/chats/utils/constants";
import { chatTitleLookup } from "@/features/chats/utils/conversations";
import { projectLabel, projectNames } from "@/features/chats/utils/sessions";
import { useProjectFrameworks } from "@/features/sandbox/hooks/use-project-frameworks";
import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useAgentRuns, useProjects } from "@/features/sandbox/hooks/use-sandbox-queries";
import { useSandboxRefresh } from "@/features/sandbox/hooks/use-sandbox-refresh";
import { describeError } from "@/features/sandbox/utils/errors";
import { useVerdictNavigation } from "@/features/verdicts/hooks/use-verdict-navigation";

import {
  ALL_INBOX_PROJECTS,
  filterInboxByProject,
  groupInbox,
  inboxProjectOptions,
  inboxTarget,
  inboxTitle,
  isUnread,
  type InboxTarget,
} from "../utils/group";
import { INBOX_ACTIONS } from "../utils/actions";
import { inboxKindMeta } from "../utils/kinds";
import { useInbox, useMarkInboxRead } from "./use-inbox";

export function useInboxScreen() {
  const nav = useSandboxNavigation();
  const chats = useChatNavigation();
  const verdicts = useVerdictNavigation();
  const { sandbox, hydrated } = useSandboxClient();
  const inbox = useInbox();
  const projects = useProjects();
  const frameworks = useProjectFrameworks();
  const sessions = useSessions({ limit: CHAT_LIST_LIMIT });
  const runs = useAgentRuns();
  const markRead = useMarkInboxRead();
  const { refreshing, refresh } = useSandboxRefresh();
  const { mutate } = markRead;

  const [selectedProject, setSelectedProject] = useState(ALL_INBOX_PROJECTS);

  const items = inbox.data?.items;
  const names = useMemo(() => projectNames(projects.data), [projects.data]);
  const chatTitle = useMemo(() => chatTitleLookup(sessions.data, runs.data), [sessions.data, runs.data]);
  const forkOf = useForkOrigin(sessions.data);
  const projectOptions = useMemo(() => inboxProjectOptions(items ?? [], names), [items, names]);
  // Fall back to every project once the chosen one has nothing left in the inbox.
  const projectFilter = projectOptions.some((option) => option.value === selectedProject)
    ? selectedProject
    : ALL_INBOX_PROJECTS;
  const sections = useMemo(() => groupInbox(filterInboxByProject(items ?? [], projectFilter)), [items, projectFilter]);
  const unreadCount = inbox.data?.unreadCount ?? 0;

  const go = useCallback(
    (target: InboxTarget | null) => {
      if (!target) return;
      if (target.kind === "verdict") verdicts.open(target.id);
      else if (target.kind === "file") nav.files(target.id);
      else if (target.kind === "agentRun") nav.agentRun(target.id);
      else if (target.kind === "terminal") nav.terminal(target.id);
      else if (target.kind === "chat") chats.resume(target.id);
      else nav.project(target.id);
    },
    [nav, chats, verdicts],
  );

  const open = useCallback(
    (item: InboxItem) => {
      if (isUnread(item)) mutate({ ids: [item.id] });
      go(inboxTarget(item));
    },
    [mutate, go],
  );

  const markOne = useCallback((item: InboxItem) => {
    if (isUnread(item)) mutate({ ids: [item.id] });
  }, [mutate]);

  const headerActions = useMemo<HeaderAction[]>(
    () =>
      unreadCount > 0
        ? [{ ...INBOX_ACTIONS.markAllRead, onPress: () => mutate({ all: true }), disabled: markRead.isPending }]
        : [],
    [unreadCount, mutate, markRead.isPending],
  );

  return {
    hydrated,
    paired: sandbox !== null,
    back: () => (router.canGoBack() ? router.back() : router.replace("/")),
    pair: nav.pair,
    sections,
    projectOptions,
    projectFilter,
    selectProject: setSelectedProject,
    projectName: (projectId: string | null) => projectLabel(projectId, names),
    frameworkOf: (projectId: string | null) => (projectId ? frameworks.get(projectId) : undefined),
    titleOf: (item: InboxItem) => inboxTitle(item, chatTitle(item)),
    forkOf: (item: InboxItem) => (inboxKindMeta(item.kind).chat ? forkOf(item) : null),
    unreadCount,
    attentionCount: inbox.data?.attentionCount ?? 0,
    loading: inbox.isLoading,
    error: inbox.error ? describeError(inbox.error) : null,
    retry: () => void inbox.refetch(),
    markError: markRead.error ? describeError(markRead.error) : null,
    open,
    markOne,
    headerActions,
    refreshing,
    refresh,
  };
}
