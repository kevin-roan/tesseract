import type { InboxCounts, InboxKind } from "@tesseract/protocol";
import type { InboxSectionId } from "./types";

export const INBOX_LABELS = {
  title: "Inbox",
  listLabel: "Inbox",
  loading: "Loading inbox…",
  refresh: "Refresh",
  markAllRead: "Mark all read",
  markRead: "Mark as read",
  markFailed: (error: string) => `Couldn't mark as read: ${error}`,
  unread: "Unread",
  project: "Project",
  allProjects: "All projects",
  failed: "Inbox is unavailable",
  retry: "Try again",
  emptyTitle: "Nothing needs you",
  emptyMessage: "When a run asks a question, wants permission, finishes a task or shares a file, it lands here.",
  disconnectedTitle: "No machine connected",
  disconnectedMessage: "Connect to a machine to see when a run needs you.",
  connect: "Open connection settings",
} as const;

export const INBOX_SECTION_LABELS: Record<InboxSectionId, string> = {
  attention: "Needs you",
  unread: "Unread",
  earlier: "Earlier",
};

export const INBOX_KIND_LABELS: Record<InboxKind, string> = {
  needs_input: "Waiting for your reply",
  permission: "Asking for permission",
  completed: "Finished",
  failed: "Failed",
  status: "Update",
  file: "Shared a file",
  verdict: "Verdict",
};

export function inboxSummary({ attentionCount, unreadCount }: InboxCounts): string | null {
  if (attentionCount > 0) return attentionCount === 1 ? "1 item waiting on you" : `${attentionCount} items waiting on you`;
  return unreadCount > 0 ? `${unreadCount} unread` : null;
}

export function inboxButtonLabel(counts: InboxCounts): string {
  const summary = inboxSummary(counts);
  return summary ? `${INBOX_LABELS.title}: ${summary}` : INBOX_LABELS.title;
}
