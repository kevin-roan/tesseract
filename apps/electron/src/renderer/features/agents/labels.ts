export const AGENTS_LABELS = {
  title: "Agents",
  untitled: "Untitled conversation",
  noProject: "No project",
  noProjectOption: "No project",
} as const;

export const FILTER_LABELS = {
  all: "All",
  running: "Running",
  attention: "Needs attention",
  archived: "Archived",
} as const;

export const STATE_LABELS = {
  running: "Running",
  succeeded: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
} as const;

export const LIST_LABELS = {
  search: "Search conversations",
  searchToggle: "Search",
  filter: "Filter",
  clearFilter: "Clear filter",
  projectFilter: "Filter by project",
  allProjects: "All",
  new: "New conversation",
  loading: "Loading conversations…",
  emptyTitle: "No conversations yet",
  emptyMessage: "Ask Claude to build, fix or explain something. Every run shows up here.",
  noMatchTitle: "Nothing matches",
  noMatchMessage: "Try another search or filter.",
  attention: "Needs you",
  terminals: "Claude in terminals",
  terminalActive: "attached",
  followUp: "follow-up",
  toggle: "Show conversations",
  conversations: "Conversations",
  archivedEmptyTitle: "Archive is empty",
  archivedEmptyMessage: "Archived conversations land here. Unarchive one to put it back in the list.",
} as const;

export const MANAGE_LABELS = {
  more: "Manage conversations",
  noun: "conversation",
  archive: "Archive",
  unarchive: "Unarchive",
  delete: "Delete…",
  deleteTooltip: "Delete conversation",
  archiveAll: "Archive all finished",
  deleteAll: "Delete all finished…",
  emptyArchive: "Empty archive…",
  archived: "Archived {count}",
  unarchived: "Restored {count}",
  deleted: "Deleted {count}",
  undo: "Undo",
  failed: "Couldn't update conversations: {error}",
  loadFailed: "Couldn't load archived conversations: {error}",
  confirmTitle: "Delete {count}?",
  confirmBody: "{count} will be removed permanently. This can't be undone.",
  confirmYes: "Delete",
  confirmNo: "Cancel",
} as const;

export const ATTENTION_LABELS = {
  openRun: "Open",
  openTerminal: "Open terminal",
  download: "Download",
  markRead: "Mark as read",
  marked: "Marked as read",
  failed: "Couldn't mark as read: {error}",
} as const;

export const ATTENTION_OPEN_LABELS = {
  file: ATTENTION_LABELS.download,
  run: ATTENTION_LABELS.openRun,
  terminal: ATTENTION_LABELS.openTerminal,
} as const;

export const ATTACHMENT_LABELS = {
  tooLarge: "{name} is larger than {limit}.",
  tooMany: "You can attach up to {limit} files to one message.",
  unreadable: "Couldn't read {name}: {error}",
  noPath: "{name} isn't a local file, so it can't be attached.",
  emptyClipboard: "There's no image on the clipboard to paste.",
  paste: "Paste image",
  promptImage: "Take a look at this image.",
  promptImages: "Take a look at these images.",
  promptFile: "Take a look at the attached file.",
  promptFiles: "Take a look at the attached files.",
} as const;

export const DETAIL_LABELS = {
  empty: "No conversation selected",
} as const;

export const NEW_LABELS = {
  title: "New conversation",
  placeholder: "Ask anything. @ files, $ skills, / commands",
  send: "Start conversation",
  close: "Close",
  project: "Project",
  failed: "Couldn't start the chat: {error}",
} as const;

export const ACCOUNT_PICKER_LABELS = {
  projectTooltip: "Claude account for this project's chats",
  defaultTooltip: "Default Claude account (chats without a project)",
  defaultBadge: "default",
  notSignedIn: "not signed in",
  usage: (account: string) => `View usage of ${account}`,
  projectChanged: (project: string, account: string) => `${project} now uses the ${account} Claude account`,
  defaultChanged: (account: string) => `Chats without a project now use the ${account} Claude account`,
  failed: (error: string) => `Couldn't switch the Claude account: ${error}`,
} as const;

export const ACCOUNT_CARRY_LABELS = {
  title: (to: string) => `Copy this chat to ${to}?`,
  body: (from: string, to: string) =>
    `This chat is in the ${from} account. The copy is made on this computer and the original stays in ${from}. If you continue in ${to}, Claude receives this chat's history, including any code in it, under that account.`,
  copy: "Copy chat",
  keep: (from: string) => `Keep on ${from}`,
  copied: (to: string) => `Chat copied to ${to}`,
  kept: (from: string) => `This chat stays on ${from}; new chats use the selected account`,
  failed: (error: string) => `Couldn't copy the chat: ${error}`,
} as const;

export const MODEL_LABELS = {
  model: "Model",
  default: "Default model",
  opus: "Opus",
  sonnet: "Sonnet",
  haiku: "Haiku",
} as const;

export const EFFORT_LABELS = {
  effort: "Effort: how much the model thinks before it answers",
  needsModel: "Pick a model to set its effort",
  default: "Default effort",
  levels: { xhigh: "Extra high" } as Readonly<Record<string, string>>,
} as const;

export const AGENT_MODEL_PICKER_LABELS = {
  picker: "Provider and model",
  fixed: "A chat keeps the provider it started with",
  providers: "Providers",
  favorites: "Favorites",
  search: "Search models...",
  empty: "No models match",
  manage: "Provider settings",
  none: "No provider",
  noneMessage: "Every provider is turned off.",
  trigger: (provider: string, model: string) => `${provider} · ${model}`,
} as const;

export const PROVIDER_LABELS = {
  states: {
    not_installed: "Its CLI is not installed.",
    signed_out: "It is not signed in.",
    disabled: "It is turned off.",
    error: "Its CLI does not work.",
  },
  allOff: "Turn on a provider to start a chat",
  off: {
    short: (name: string) => `${name} is turned off`,
    message: (name: string) => `${name} is turned off. Turn it on to continue this chat, or start a new one.`,
  },
  removed: {
    short: (name: string) => `${name} was removed`,
    message: (name: string) => `The provider of this chat, ${name}, was removed. Start a new chat to go on.`,
  },
} as const;

export const MODE_LABELS = {
  mode: "Mode: how much the agent can do before it stops to ask you",
  plan: "Plan",
  acceptEdits: "Edit",
  bypassPermissions: "Auto",
} as const;

export const SUGGESTIONS: readonly { label: string; prompt: string }[] = [
  { label: "Explain this project", prompt: "Explain how this project is structured and how to run it." },
  { label: "Fix failing tests", prompt: "Run the test suite, find the failing tests and fix them." },
  { label: "Review changes", prompt: "Review the uncommitted changes and point out bugs or risky edits." },
  { label: "Write a README", prompt: "Write a concise README with setup, scripts and project layout." },
  { label: "Build & report", prompt: "Build the project and report any errors with suggested fixes." },
];

export const QUESTION_LABELS = {
  title: (name: string) => `${name} has a question`,
  tabs: "Questions",
  other: "Type something else",
  otherPlaceholder: "Your answer",
  skip: "Skip",
  next: "Next",
  submit: "Submit",
  failed: "Couldn't send the answer: {error}",
} as const;

export const CONVERSATION_LABELS = {
  openInMain: "Open in Tesseract",
  closePreview: "Close preview",
  back: "Back",
  session: "Session {id}",
  you: "You",
  copySession: "Copy session id",
  more: "More actions",
  copied: "Session id copied",
  cancel: "Stop",
  cancelTooltip: "Stop this run",
  openTerminal: "Open terminal",
  switchToCli: "Switch to Claude CLI",
  switchToCliFork: "Continue a copy of this session in the Claude CLI; the running agent keeps its own",
  switchToCliResume: "Continue this conversation in the Claude CLI",
  switchToCliFailed: "Couldn't open the Claude CLI: {error}",
  openShell: "Shell",
  openShellTooltip: "Open a shell in this project's folder",
  download: "Download",
  reload: "Reload",
  loading: "Loading conversation…",
  loadFailedTitle: "Couldn't load this conversation",
  retry: "Try again",
  retryRun: "Retry",
  retryFailed: "Couldn't retry the run: {error}",
  retrySourceGone: "The chat this one was copied from is no longer available.",
  dismiss: "Dismiss",
  jump: "Jump to latest",
  continues: "Continues “{title}”",
  followUpPlaceholder: "Ask anything. @ files, $ skills, / commands",
  followUpRunning: (name: string) => `${name} is still working. You can reply when this run ends.`,
  followUpNoSession: "This run has no session to continue. Start a new conversation instead.",
  stoppedNotice: "This run was stopped.",
  failedNotice: "This run failed.",
  editRerun: "Edit and rerun",
  rerunning: "Editing the stopped prompt: sending starts it again as a fresh run.",
  followUpSend: "Reply",
  followUpQueue: "Queue reply",
  queuedTitle: "Queued replies",
  queuedSummary: (count: number) =>
    count === 1 ? "Queued, sends when the run finishes" : `${count} replies queued, sent one at a time as each run finishes`,
  queuedRemove: "Remove queued reply",
  queuedFailed: "Couldn't send the queued reply, it's back in the composer: {error}",
  reconnecting: "Live output dropped. Reconnecting…",
  polling: "Live output unavailable here; refreshing every few seconds.",
  cancelFailed: "Couldn't stop the run: {error}",
  cancelConfirmTitle: (name: string) => `Stop ${name}?`,
  cancelConfirmBody: "The run is cancelled. Work already written to the project stays.",
  cancelConfirmYes: "Stop run",
  cancelConfirmNo: "Keep running",
  toolInput: "Input",
  toolOutput: "Result",
  resultDone: "Finished",
  resultFailed: "Run failed",
  resultCancelled: "Run cancelled",
  copyCode: "Copy",
  codeCopied: "Copied to clipboard",
  copyReply: "Copy reply",
  openTurn: "Open turn",
  previousChat: "Previous chat",
  openPreviousChat: "Open previous chat",
  previousChatLoading: "Loading previous chat…",
  previousChatLoadFailed: "Couldn't load the previous chat.",
} as const;

export const LIMIT_LABELS = {
  waiting: "Usage limit reached. This chat continues by itself at {time}, in {left}.",
  resuming: "The usage limit has reset. Continuing this chat…",
  limited: "Usage limit reached. It resets at {time}.",
  reset: "The usage limit has reset.",
  cancel: "Don't continue",
  enable: "Continue automatically",
  resume: "Continue now",
  failed: "Couldn't change that: {error}",
} as const;

export const SESSION_LABELS = {
  empty: "Nothing was said in this chat yet.",
  truncated: "Older messages are not shown.",
} as const;

export const TIME_LABELS = {
  justNow: "just now",
  now: "now",
  minutesAgo: "{n}m ago",
  hoursAgo: "{n}h ago",
  daysAgo: "{n}d ago",
} as const;

export const TOKEN_LABELS = {
  one: "token",
  many: "tokens",
} as const;

export function formatLabel(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

export const AGENT_SHELLS_LABELS = {
  title: "Shells",
  summary: (count: number) => (count === 1 ? "1 shell running" : `${count} shells running`),
  show: "Show running shells",
  hide: "Hide running shells",
  viewLog: "View log",
  hideLog: "Hide log",
  logEmpty: "No output yet",
  logTruncated: "Showing the end of the output",
  running: "Running",
  ended: "Ended",
} as const;

export const RUNNING_WORK_LABELS = {
  title: "Running",
  summary: (count: number) => (count === 1 ? "1 task running" : `${count} tasks running`),
  show: "Show running tasks",
  hide: "Hide running tasks",
  openLogs: "Open logs",
  stopTitle: (name: string) => `Stop ${name}?`,
  stopBody: "It keeps running after the run finishes until you stop it.",
  stopConfirm: "Stop",
  cancel: "Cancel",
  stopped: (name: string) => `Stopped ${name}`,
} as const;

export const NEW_WINDOW_LABELS = {
  description: "Start a chat with the rest of this message in a new window",
  opened: "Opened the new chat in its own window",
  openFailed: (error: string) => `Couldn't open the chat window: ${error}`,
} as const;

export const FORK_LABELS = {
  reply: "Fork chat from here",
  menu: "Fork chat",
  notice: "New chat forked from here. The original stays unchanged; your next message starts the fork.",
  cancel: "Cancel",
} as const;

export const HANDOFF_LABELS = {
  menu: "Continue with another provider…",
  notice: "Out of usage, or stuck? A copy of this chat can go on with another provider.",
  action: "Continue with…",
  title: "Continue with another provider",
  body: (name: string) =>
    `This chat is copied to ${name} as a new chat, and its text is sent to ${name}. The original chat and its history stay as they are.`,
  providers: "Continue with",
  message: (name: string) => `Message to ${name}`,
  stopsResume: "This chat was going to continue by itself once its limit resets. That is turned off when the copy starts.",
  confirm: "Copy and continue",
  cancel: "Cancel",
  failed: (error: string) => `Couldn't copy the chat: ${error}`,
  switched: (name: string) => `Continued with ${name}`,
} as const;

export const CLEAR_LABELS = {
  button: "Clear chat",
  notice: "Chat cleared. Your next message starts a fresh session.",
  restore: "Show chat",
  description: "Clear this chat's screen and start fresh; the chat stays in the list",
} as const;

export const FILE_MENTION_LABELS = {
  noProject: "No project selected, so there are no files to mention.",
  empty: "This project has no files yet.",
  failed: "Couldn't search this project's files.",
} as const;

export const SLASH_TAG_LABELS = {
  app: "app",
  skill: "skill",
  command: "command",
  user: "user",
  project: "project",
} as const;

export const DESKTOP_NOTIFICATION_LABELS = {
  appName: "Tesseract",
} as const;
