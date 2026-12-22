import { pluralize } from "@/features/sandbox/utils/format";

export const COMPOSER_COPY = {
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
  files: "Files",
  filesDetail: "Browse this project's files",
  allFiles: "Files on this computer",
  terminals: "Terminals",
  terminalsDetail: "All open terminals",
  project: "Project",
  projectDetail: "Processes, git and settings",
} as const;
