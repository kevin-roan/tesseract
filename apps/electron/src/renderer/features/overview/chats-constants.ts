import { ALL_PROJECTS_KEY } from "../agents/constants";
import type { IconName } from "../../theme/icons";
import type { ChatFilters, ChatGrouping, ChatStatus, ChatView, DateBucket } from "./chats-types";

export const DEFAULT_CHAT_FILTERS: ChatFilters = { view: "chats", status: "active", project: ALL_PROJECTS_KEY, grouping: "date", query: "" };

export const CHATS_STORAGE_KEY = "tesseract.overview-chats";

export const DATE_BUCKETS: readonly DateBucket[] = ["running", "today", "yesterday", "week", "month", "older"];
export const DATE_BUCKET_DAYS = { week: 6, month: 29 } as const;

export const STATUS_GROUPS = ["attention", "running", "failed", "succeeded", "cancelled"] as const;
export type StatusGroup = (typeof STATUS_GROUPS)[number];

export const VIEW_ICONS: Record<ChatView, IconName> = { chats: "chat", projects: "projects" };

export const STATUS_ICONS: Record<ChatStatus, IconName> = {
  active: "chat",
  running: "status-progress",
  attention: "warning",
  finished: "status-done-all",
  archived: "archive",
};

export const GROUPING_ICONS: Record<ChatGrouping, IconName> = { date: "history", project: "projects", status: "status-todo" };

export const DATE_BUCKET_ICONS: Record<DateBucket, IconName | null> = {
  running: "status-progress",
  today: null,
  yesterday: null,
  week: null,
  month: null,
  older: null,
};

export const STATUS_GROUP_ICONS: Record<StatusGroup, IconName> = {
  attention: "warning",
  running: "status-progress",
  failed: "failed",
  succeeded: "status-done-all",
  cancelled: "status-canceled",
};
