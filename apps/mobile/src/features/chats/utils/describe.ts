import { formatRelativeTime } from "@/features/sandbox/utils/format";

import { CHATS_TAB_COPY } from "./content";
import { conversationPlace, type Conversation } from "./conversations";

export const conversationDetail = (item: Conversation, projectName: (projectId: string | null) => string | null): string =>
  [item.forked ? CHATS_TAB_COPY.forked : null, conversationPlace(item, projectName) ?? CHATS_TAB_COPY.noProject].filter(Boolean).join(" · ");

export const conversationAge = (item: Conversation, now: number): string => formatRelativeTime(item.updatedAt, now);
