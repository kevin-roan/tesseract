import type { VerdictActionState, VerdictChatStatus, VerdictState } from "@tesseract/protocol";
import type { ActionPreset, ChatPickerStatus, NotifyKey } from "./types";

export const VERDICTS_LABELS = {
  title: "Verdicts",
  listLabel: "Verdicts",
  newVerdict: "New verdict",
  refresh: "Refresh",
  loading: "Loading verdicts…",
  errorTitle: "Couldn't load verdicts",
  retry: "Try again",
  empty: {
    title: "No verdicts yet",
    message: "Select chats in the sidebar (Ctrl or Cmd-click, Shift-click for a range) and create a verdict to watch them and act once they all finish.",
  },
  sections: { active: "Active", finished: "Finished" },
  progress: (finished: number, total: number) => `${finished}/${total} finished`,
  attentionCount: (count: number) => (count === 1 ? "1 needs you" : `${count} need you`),
  failedCount: (count: number) => `${count} failed`,
  chatPreview: (title: string, others: number) => (others > 0 ? `${title} +${others}` : title),
  chats: "Chats",
  actions: "Then",
  noActions: "No follow-up actions: only notifications.",
  requireSuccess: "Only if every chat succeeds",
  openChat: (title: string) => `Open ${title}`,
  menu: (name: string) => `${name} actions`,
  runNow: "Run now",
  runNowTooltip: "Run the actions now, without waiting for the chats",
  runAnyway: "Run actions anyway",
  runAgain: "Run actions again",
  retryActions: "Retry actions",
  retryChats: (count: number) => (count === 1 ? "Retry chat" : `Retry ${count} chats`),
  retryChatsTooltip: "Start the chats that did not succeed again, then run the actions once all finish",
  failure: {
    action: (index: number) => `Action ${index} failed, so the verdict stopped there.`,
    chats: (count: number, skipped: boolean) =>
      `${count === 1 ? "1 chat" : `${count} chats`} did not succeed${skipped ? ", so the actions were skipped" : ""}.`,
  },
  openRun: "Open chat",
  cancel: "Stop watching",
  delete: "Delete",
  edit: "Edit…",
  deleteConfirm: {
    heading: (name: string) => `Delete “${name}”?`,
    body: "The chats keep running; only the verdict and its results go away.",
    confirm: "Delete",
    cancel: "Keep",
  },
  failed: (error: string) => `Verdict: ${error}`,
  created: (name: string) => `Watching “${name}”`,
} as const;

export const VERDICT_STATE_LABELS: Record<VerdictState, string> = {
  watching: "Watching",
  acting: "Running actions",
  done: "Done",
  failed: "Failed",
  cancelled: "Stopped",
};

export const CHAT_STATUS_LABELS: Record<VerdictChatStatus, string> = {
  running: "Running",
  attention: "Needs you",
  succeeded: "Succeeded",
  failed: "Failed",
  cancelled: "Cancelled",
};

export const ACTION_STATE_LABELS: Record<VerdictActionState, string> = {
  pending: "Pending",
  running: "Running",
  succeeded: "Done",
  failed: "Failed",
  skipped: "Skipped",
};

export const VERDICT_FORM_LABELS = {
  createTitle: "New verdict",
  editTitle: "Edit verdict",
  create: "Create verdict",
  save: "Save",
  cancel: "Cancel",
  name: "Name",
  namePlaceholder: "Verdict name",
  chats: "Chats",
  noChats: "Pick at least one chat.",
  notify: "Notify me when",
  notifyOptions: {
    attention: "A chat needs me",
    failure: "A chat fails",
    eachFinished: "Each chat finishes",
    allFinished: "All finish",
  } satisfies Record<NotifyKey, string>,
  actions: "Then, once all finish",
  actionsEmpty: "Optional. Add steps to run after the last chat finishes.",
  actionsHint: "Run in order; a failing action skips the rest.",
  requireSuccess: "Only if every chat succeeded",
  summary: (chats: number, steps: number) =>
    [chats === 0 ? "No chats picked yet" : chats === 1 ? "1 chat" : `${chats} chats`, steps === 0 ? null : steps === 1 ? "1 step" : `${steps} steps`].filter(Boolean).join(" · "),
  presets: {
    commit: "Commit",
    push: "Push",
    pull: "Pull",
    build: "Build",
    command: "Run command",
    prompt: "Ask agent",
  } satisfies Record<ActionPreset, string>,
  moveUp: "Move up",
  moveDown: "Move down",
  removeAction: "Remove action",
  commitMessage: "Commit message (optional: summarises the chats)",
  buildTarget: "Build target",
  noBuildTargets: "This project has no build targets.",
  buildNeedsProject: "Pick a project to choose what to build.",
  buildProfile: "Profile",
  command: "Command, e.g. bun run electron:dist",
  prompt: "What should the agent do?",
  project: "Actions run in",
  noProject: "Pick a project for the actions",
  errors: {
    command: "Enter a command.",
    prompt: "Enter a prompt.",
    target: "Pick a build target.",
    project: "Pick the project the actions run in.",
    name: "Enter a name.",
  },
  defaultName: (count: number, project: string | null) => {
    if (count === 0) return "";
    const chats = count === 1 ? "1 chat" : `${count} chats`;
    return project ? `${project} · ${chats}` : chats;
  },
  untitledChat: "Untitled conversation",
} as const;

export const CHAT_PICKER_LABELS = {
  title: "Chats",
  search: "Search chats…",
  status: "Status",
  statuses: { all: "All", running: "Running", completed: "Completed", errored: "Errored" } satisfies Record<ChatPickerStatus, string>,
  statusCount: (label: string, count: number) => `${label} ${count}`,
  project: "Project",
  allProjects: "All projects",
  list: "Chats",
  running: "Running",
  errored: "Errored",
  empty: "No chats match these filters.",
  none: "No chats yet.",
  selected: (count: number) => (count === 1 ? "1 selected" : `${count} selected`),
  clear: "Clear",
} as const;

export const VERDICT_ACTION_LABELS = {
  git: { commit: "Commit", push: "Push", pull: "Pull" },
  build: "Build",
  command: "Run",
  prompt: (agent: string | null) => `Ask ${agent ?? "agent"}`,
  summary: (lead: string, detail: string | null) => (detail ? `${lead} · ${detail}` : lead),
} as const;

export const SELECTION_LABELS = {
  count: (count: number) => (count === 1 ? "1 selected" : `${count} selected`),
  createVerdict: "Create verdict",
  clear: "Clear",
  label: "Selected chats",
} as const;

export const RUN_MENU_LABELS = {
  label: (title: string) => `${title} actions`,
  open: "Open conversation",
  select: "Add to selection",
  deselect: "Remove from selection",
  verdictSelection: (count: number) => `Create verdict for ${count} chats…`,
  verdictOne: "Create verdict…",
  verdictRunning: "Verdict for running chats…",
} as const;

export const VERDICT_PALETTE_LABELS = {
  create: "New verdict…",
  keywords: ["verdict", "watch", "monitor", "chats", "parallel"],
} as const;
