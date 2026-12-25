import { formatRelativeTime } from "@/features/sandbox/utils/format";

import { CHATS_TAB_COPY } from "./content";
import { conversationPlace, type Conversation } from "./conversations";

type ProjectName = (projectId: string | null) => string | null;

/** "Fork · my-app", for widgets, which have one line for it; null when there is nothing to say. */
export const conversationOrigin = (item: Conversation, projectName: ProjectName): string | null =>
  [item.fork ? CHATS_TAB_COPY.forked : null, conversationPlace(item, projectName)].filter(Boolean).join(" · ") || null;

export const conversationDetail = (item: Conversation, projectName: ProjectName): string =>
  conversationPlace(item, projectName) ?? CHATS_TAB_COPY.noProject;

export const conversationAge = (item: Conversation, now: number): string => formatRelativeTime(item.updatedAt, now);
