import { formatRelativeTime } from "@/features/sandbox/utils/format";

import { CHATS_TAB_COPY } from "./content";
import { conversationPlace, type Conversation } from "./conversations";

export const conversationDetail = (item: Conversation, projectName: (projectId: string | null) => string | null): string =>
  conversationPlace(item, projectName) ?? CHATS_TAB_COPY.noProject;

export const conversationAge = (item: Conversation, now: number): string => formatRelativeTime(item.updatedAt, now);
