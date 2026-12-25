import type { ForkOrigin } from "../../components/ForkedFrom";
import type { ChatRange } from "@tesseract/protocol";
import type { IconName } from "../../theme/icons";
import type { Tone } from "../../theme/colors";

export const CHAT_VIEWS = ["chats", "projects"] as const;
export type ChatView = (typeof CHAT_VIEWS)[number];

export const CHAT_STATUSES = ["active", "running", "attention", "finished", "archived"] as const;
export type ChatStatus = (typeof CHAT_STATUSES)[number];

export const CHAT_GROUPINGS = ["date", "project", "status"] as const;
export type ChatGrouping = (typeof CHAT_GROUPINGS)[number];

export type DateBucket = "running" | "today" | "yesterday" | "week" | "month" | "older";

/** Filter state of the Overview chat list; kept in a store so it survives navigation. */
export interface ChatFilters {
  view: ChatView;
  status: ChatStatus;
  /** `ALL_PROJECTS_KEY`, `NO_PROJECT_KEY` or a project id. */
  project: string;
  grouping: ChatGrouping;
  query: string;
}

export interface ChatProject {
  id: string | null;
  name: string;
  /** Framework logo slug (`theme/logos`); null shows the generic glyph. */
  logo: string | null;
  /** Hue from `projectTint`, null for no project. */
  tint: number | null;
  /** User-chosen hex color (#rrggbb), overrides `tint` when set. */
  color?: string | null;
}

export interface ChatRowItem {
  id: string;
  title: string;
  project: ChatProject;
  state: "running" | "succeeded" | "failed" | "cancelled";
  stateLabel: string;
  tone: Tone;
  running: boolean;
  archived: boolean;
  /** Finished since the user last looked. */
  unseen: boolean;
  /** Waiting for input or permission. */
  attention: boolean;
  /** Marked by the user to check later. */
  needsMe: boolean;
  /** Relative start time, e.g. "5m ago". */
  time: string;
  /** Absolute timestamp for the tooltip. */
  timeTitle: string;
  /** "12.4k tokens · 3m 10s" or "". */
  meta: string;
  followUp: boolean;
  /** Where a forked chat came from, null when it is not a fork. */
  fork: ForkOrigin | null;
  /** Last line of the result or error, may be empty. */
  preview: string;
  canRetry: boolean;
  canArchive: boolean;
  canUnarchive: boolean;
}

export interface ChatGroup {
  key: string;
  label: string;
  /** Leading glyph; projects use `project` instead. */
  icon: IconName | null;
  project: ChatProject | null;
  items: readonly ChatRowItem[];
}

export interface ProjectRowItem {
  key: string;
  project: ChatProject;
  framework: string | null;
  chats: number;
  running: number;
  attention: number;
  /** Relative last Claude activity or "" when never used. */
  lastActive: string;
  confidential: boolean;
  /** Project page, or the agents page for "No project". */
  openable: boolean;
}

export interface FilterOption<T extends string = string> {
  id: T;
  label: string;
  /** null hides the count (e.g. archived before it has loaded). */
  count: number | null;
  icon?: IconName;
}

export interface ProjectFilterChoice {
  id: string;
  label: string;
  project: ChatProject | null;
  count: number;
}

export type ChatsPlaceholder = { kind: "loading" } | { kind: "empty"; title: string; message: string; canClear: boolean } | null;

/** Everything the Overview chat section renders. Produced by `useOverviewChats`. */
export interface OverviewChatsModel {
  filters: ChatFilters;
  range: ChatRange;
  setRange: (range: ChatRange) => void;
  viewOptions: readonly FilterOption<ChatView>[];
  statusOptions: readonly FilterOption<ChatStatus>[];
  groupingOptions: readonly FilterOption<ChatGrouping>[];
  projectOptions: readonly ProjectFilterChoice[];
  /** Label of the selected project filter, null when all projects. */
  projectLabel: string | null;
  /** True when any filter differs from the defaults (shows "Clear"). */
  filtered: boolean;
  groups: readonly ChatGroup[];
  projects: readonly ProjectRowItem[];
  /** Number of rows shown, for the header counter. */
  total: number;
  placeholder: ChatsPlaceholder;
  setView: (view: ChatView) => void;
  setStatus: (status: ChatStatus) => void;
  setProject: (project: string) => void;
  setGrouping: (grouping: ChatGrouping) => void;
  setQuery: (query: string) => void;
  clearFilters: () => void;
  openChat: (id: string) => void;
  openProject: (id: string | null) => void;
  /** Shows only this project's chats (Projects view → Chats view). */
  showProjectChats: (id: string | null) => void;
  newChat: () => void;
  retry: (id: string) => void;
  archive: (id: string) => void;
  unarchive: (id: string) => void;
}
