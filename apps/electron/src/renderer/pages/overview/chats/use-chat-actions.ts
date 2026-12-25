import { useMemo } from "react";
import type { RowAction } from "../../../components/RecordRow";
import type { ChatRowItem } from "../../../features/overview/chats-types";
import { CHATS_LABELS as L } from "../../../features/overview/labels";

export interface ChatActionHandlers {
  retry(id: string): void;
  archive(id: string): void;
  unarchive(id: string): void;
}

export function useChatActions(item: ChatRowItem, handlers: ChatActionHandlers): readonly RowAction[] {
  const { id, canRetry, canArchive, canUnarchive } = item;
  const { retry, archive, unarchive } = handlers;
  return useMemo(() => {
    const actions: RowAction[] = [];
    if (canRetry) actions.push({ id: "retry", icon: "refresh", label: L.retry, onActivate: () => retry(id) });
    if (canUnarchive) actions.push({ id: "unarchive", icon: "unarchive", label: L.unarchive, onActivate: () => unarchive(id) });
    if (canArchive) actions.push({ id: "archive", icon: "archive", label: L.archive, onActivate: () => archive(id) });
    return actions;
  }, [archive, canArchive, canRetry, canUnarchive, id, retry, unarchive]);
}
