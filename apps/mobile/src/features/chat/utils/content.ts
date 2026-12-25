import { pluralize } from "@/features/sandbox/utils/format";

export const COMPOSER_COPY = {
  effort: "Effort",
  noProject: "No project",
  transcribing: "Transcribing…",
  dismiss: "Dismiss",
  attach: "Attach",
  project: "Project",
  switchingAccount: "Switching…",
  chatPlaceholder: "Ask anything…",
  replyPlaceholder: "Reply…",
  queuePlaceholder: "Working… queue your next message",
  resumePlaceholder: "What should happen next…",
  removeQueued: "Remove queued message",
} as const;

export const NEEDS_ME_COPY = {
  label: "Needs me",
  mark: "Highlights this chat so you check it later",
  clear: "Removes the highlight once you checked it",
} as const;

export const COMPOSER_PROVIDER_COPY = {
  manage: "Manage providers",
  search: "Search models",
  noMatch: "Nothing matches",
  gone: "This chat's provider was removed. Start a new chat to go on with another one.",
  off: (name: string) => `${name} is turned off, and this chat stays with it. Turn it on again to go on, or start a new chat.`,
  noneOn: "No provider is turned on. Turn one on to start a chat.",
} as const;

export const NEW_CHAT_COPY = {
  title: "New chat",
  message: "Create a project folder for this chat, or chat in the workspace without one.",
  nameLabel: "Project name",
  create: "Create project",
  skip: "Chat without a project",
  subtitle: "Plan, edit, debug and ship code with AI on this computer.",
} as const;

export const QUESTION_COPY = {
  waiting: "Waiting for you",
  other: "Type something else",
  otherPlaceholder: "Your answer",
  skip: "Skip",
  next: "Next",
  submit: "Submit",
} as const;

export const CONVERSATION_COPY = {
  loading: "Loading chat…",
  loadFailed: "Couldn't load this chat",
  retry: "Retry",
  tryAgain: "Try again",
  error: "Error",
  chatTab: "Chat",
  changesTab: "Changes",
  syncTitle: "Sync",
  jump: "Jump to latest",
  noChangesMessage: "Files changed since this chat started show up here.",
  you: "You",
  copyReply: "Copy reply",
  replyCopied: "Copied",
  stop: "Stop run",
  reload: "Reload",
  originTitle: "Continued chat",
  originMessage: (title: string | null) =>
    `${title ? `“${title}” was` : "This chat was"} started outside the app, in a terminal or on the desktop. Its earlier messages aren't shown here.`,
} as const;

export const FORK_COPY = {
  fromHere: "Fork chat from here",
  title: "New chat from here",
  message: "Your next message starts a separate chat. The original stays unchanged.",
  cancel: "Cancel",
  draft: "Fork",
  placeholder: "Message the new chat…",
  originTitle: "Forked chat",
  originMessage: (title: string | null) => `Forked from ${title ? `“${title}”` : "another chat"}. Its earlier messages aren't shown here.`,
} as const;

export const queuedLabel = (count: number): string =>
  count === 1 ? "Queued, sends when the run finishes" : `${pluralize(count, "message")} queued, sent one at a time as each run finishes`;

export const RUN_TOOLS_COPY = {
  more: "More",
  title: "Open",
  shell: "Shell",
  shellDetail: "A terminal in this project",
  claudeCli: "Claude CLI",
  claudeCliResume: "Continue this chat in the terminal",
  claudeCliFork: "Continue a copy of this chat while it runs",
  fork: "Fork chat",
  forkDetail: "Continue in a new chat, keep this one as it is",
  files: "Files",
  filesDetail: "Browse this project's files",
  allFiles: "Files on this computer",
  terminals: "Terminals",
  terminalsDetail: "All open terminals",
  project: "Project",
  projectDetail: "Processes, git and settings",
} as const;
