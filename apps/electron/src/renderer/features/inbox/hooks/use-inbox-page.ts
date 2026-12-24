import type { ClaudeSession, InboxItem } from "@tesseract/protocol";
import { useCallback, useMemo, useState } from "react";
import { describeError, useConnectionState } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { useNavigateTo, usePreferencesRoute } from "../../../app/navigation";
import { useSettings } from "../../../app/settings";
import { useAgentDetails, useInboxCache } from "../../agents/hooks/use-agent-details";
import { useNow } from "../../agents/hooks/use-now";
import { projectNames } from "../../agents/model";
import { projectBadges } from "../../agents/tints";
import { useWorkspaceProjects, useWorkspaceRuns } from "../../projects/hooks/use-workspace";
import { ALL_INBOX_PROJECTS } from "../constants";
import { inboxSummary } from "../labels";
import { chatTitleLookup, filterInbox, inboxProjectOptions, inboxRowSections, inboxTarget, isUnread } from "../model";
import { useInbox } from "./use-inbox";
import { useMarkInboxRead } from "./use-mark-inbox-read";

export type InboxPageStatus = "disconnected" | "loading" | "error" | "empty" | "content";

const NO_ITEMS: InboxItem[] = [];

export function useInboxPage() {
  const connected = useApiClient() !== null;
  const connecting = useConnectionState((state) => state.status === "discovering" || state.status === "connecting");
  const query = useInbox();
  const { sessions } = useAgentDetails();
  const runs = useWorkspaceRuns();
  const { projects } = useWorkspaceProjects();
  const { claudeChatTitles } = useSettings();
  const now = useNow();
  const navigateTo = useNavigateTo();
  const { openPreferences } = usePreferencesRoute();
  const unreadCache = useInboxCache();
  const mark = useMarkInboxRead();
  const [selectedProject, setProject] = useState<string>(ALL_INBOX_PROJECTS);
  const [transcript, setTranscript] = useState<ClaudeSession | null>(null);

  const items = query.data?.items ?? NO_ITEMS;
  const names = useMemo(() => projectNames(projects), [projects]);
  const badges = useMemo(() => projectBadges(projects), [projects]);
  const titleOf = useMemo(() => chatTitleLookup(runs, sessions, claudeChatTitles), [runs, sessions, claudeChatTitles]);
  const projectOptions = useMemo(() => inboxProjectOptions(items, names), [items, names]);
  /** Back to every project once the chosen one has nothing left in the inbox. */
  const project = projectOptions.some((option) => option.id === selectedProject) ? selectedProject : ALL_INBOX_PROJECTS;
  const sections = useMemo(
    () => inboxRowSections(filterInbox(items, project), { names, badges, titleOf, now }),
    [items, project, names, badges, titleOf, now],
  );

  const markRead = useCallback(
    (item: InboxItem) => {
      if (!isUnread(item)) return;
      unreadCache.removeItem(item.id);
      void mark({ ids: [item.id] });
    },
    [unreadCache, mark],
  );

  const open = useCallback(
    (item: InboxItem) => {
      markRead(item);
      const target = inboxTarget(item, runs, sessions);
      if (target?.kind === "page") navigateTo(target.page, target.params);
      else if (target) setTranscript(target.session);
    },
    [markRead, runs, sessions, navigateTo],
  );

  const status: InboxPageStatus = query.data
    ? items.length === 0
      ? "empty"
      : "content"
    : query.error
      ? "error"
      : connected || connecting
        ? "loading"
        : "disconnected";
  const unreadCount = query.data?.unreadCount ?? 0;
  const { refetch } = query;

  return {
    status,
    error: query.error ? describeError(query.error) : null,
    sections,
    summary: query.data ? inboxSummary(query.data) : null,
    hasUnread: unreadCount > 0,
    projectOptions,
    project,
    filtered: project !== ALL_INBOX_PROJECTS,
    setProject,
    open,
    markRead,
    markAllRead: useCallback(() => void mark({ all: true }), [mark]),
    refresh: useCallback(() => void refetch(), [refetch]),
    connect: useCallback(() => openPreferences("connection"), [openPreferences]),
    transcript,
    closeTranscript: useCallback(() => setTranscript(null), []),
  };
}

export type InboxPageModel = ReturnType<typeof useInboxPage>;
