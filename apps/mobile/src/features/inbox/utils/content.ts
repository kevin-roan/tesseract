import { pluralize } from "@/features/sandbox/utils/format";

export const INBOX_COPY = {
  title: "Inbox",
  unread: "Unread",
  markHint: "Long press to mark as read",
  unpairedTitle: "No computer paired",
  unpairedMessage: "Pair a computer to see when a run needs you.",
  pair: "Pair a computer",
  failed: "Inbox is unavailable",
  retry: "Retry",
  emptyTitle: "Nothing needs you",
  emptyMessage: "When a run asks a question, wants permission, finishes a task or shares a file, it lands here.",
} as const;

export function inboxSubtitle(attention: number, unread: number): string | undefined {
  if (attention > 0) return `${pluralize(attention, "item")} waiting on you`;
  return unread > 0 ? `${unread} unread` : undefined;
}
