import type { InboxItem } from "@tesseract/protocol";
import { useEffect, useRef } from "react";
import { showToast, TOAST_TIMEOUT_MS, useToastStore } from "../../../components/Toast";
import { ATTENTION_LABELS } from "../../../features/agents/labels";
import { isFileItem, noticeStyle } from "../../../features/agents/model";

export interface AttentionToastHandlers {
  openItem(item: InboxItem): void;
  markRead(item: InboxItem): void;
}

const shownKeys = new Set<string>();
const keyOf = (item: InboxItem) => `${item.id}:${item.updatedAt}`;

/** Toasts each unread item of the open chat once. A timed-out item stays unread; one handled elsewhere takes its toast along. */
export function useAttentionToasts(items: readonly InboxItem[], active: boolean, { openItem, markRead }: AttentionToastHandlers): void {
  const toasts = useRef(new Map<string, number>());
  useEffect(() => {
    const current = new Set(items.map(keyOf));
    for (const [key, id] of toasts.current) {
      if (current.has(key)) continue;
      useToastStore.getState().dismiss(id);
      toasts.current.delete(key);
    }
    if (!active) return;
    for (const item of items) {
      const key = keyOf(item);
      if (shownKeys.has(key)) continue;
      shownKeys.add(key);
      const file = isFileItem(item);
      const id = showToast(item.body, {
        ...noticeStyle(item),
        title: item.title,
        placement: "bottom-right",
        timeoutMs: TOAST_TIMEOUT_MS.attention,
        action: file
          ? { label: ATTENTION_LABELS.download, run: () => openItem(item) }
          : { label: ATTENTION_LABELS.markRead, run: () => markRead(item) },
      });
      toasts.current.set(key, id);
    }
  }, [items, active, openItem, markRead]);
}
