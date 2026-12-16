export const CHATS_TAB_COPY = {
  inbox: "Inbox",
  inboxUnread: "Inbox, unread",
  newChat: "New chat",
  composer: "Ask anything…",
  emptyTitle: "No chats yet",
  emptyMessage: "Ask something below to start one.",
  noMatchTitle: "No chats match",
  noMatchMessage: "Try another search or filter.",
  clear: "Clear filters",
  search: "Search chats",
  searchOpen: "Search chats",
  searchClose: "Close search",
  options: "Filter and group",
  noProject: "No project",
  allProjects: "All projects",
  groupDate: "Group by date",
  groupProject: "Group by project",
  retry: "Retry",
  attention: "needs you",
  running: "running",
} as const;

export const CHATS_SCREEN_COPY = {
  title: "Chats",
  subtitle: "Conversations on this computer",
  newChat: "New chat",
  emptyTitle: "No chats yet",
  emptyMessage: "Start a chat. Sessions from the terminal show up here too.",
  failed: "Chats are unavailable",
  retry: "Retry",
  resumeSubtitle: "Continue this chat",
} as const;

export const FILTER_LABELS = { all: "All", running: "Running", attention: "Needs you" } as const;

export const STATUS_TONES = { offline: "danger", inbox: "warning", build: "info" } as const;
