import { formatTokens } from "@/features/home/utils/tokens";
import { formatRelativeTime } from "@/features/sandbox/utils/format";

import { CHATS_TAB_COPY } from "./content";
import type { Conversation } from "./conversations";

export const conversationDetail = (item: Conversation, project: string | null): string =>
  [project ?? CHATS_TAB_COPY.noProject, item.tokens === null ? null : `${formatTokens(item.tokens)} tokens`].filter(Boolean).join(" · ");

export const conversationAge = (item: Conversation, now: number): string => formatRelativeTime(item.updatedAt, now);
