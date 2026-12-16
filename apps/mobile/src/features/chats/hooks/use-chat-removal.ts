import { useCallback } from "react";

import { showToast } from "@/components/ui/toast";
import { useDeleteSessions } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { describeError } from "@/features/sandbox/utils/errors";
import { confirm } from "@/lib/confirm";

import { CHATS_TAB_COPY } from "../utils/content";
import type { Conversation } from "../utils/conversations";

const merge = (items: readonly Conversation[]) => ({
  sessionIds: [...new Set(items.flatMap((item) => item.removal.sessionIds))],
  runIds: [...new Set(items.flatMap((item) => item.removal.runIds))],
});

/** Deletes one chat, or every finished chat in a list, after asking. */
export function useChatRemoval() {
  const { mutateAsync, isPending } = useDeleteSessions();

  const run = useCallback(
    async (items: readonly Conversation[]) => {
      try {
        await mutateAsync(merge(items));
      } catch (error) {
        showToast({ message: `${CHATS_TAB_COPY.deleteFailed}: ${describeError(error)}`, tone: "danger" });
      }
    },
    [mutateAsync],
  );

  const remove = useCallback(
    async (item: Conversation) => {
      if (item.state === "running") return;
      const ok = await confirm({
        title: CHATS_TAB_COPY.deleteTitle,
        message: `${item.title}\n\n${CHATS_TAB_COPY.deleteMessage}`,
        confirmLabel: CHATS_TAB_COPY.deleteConfirm,
        destructive: true,
      });
      if (ok) await run([item]);
    },
    [run],
  );

  const removeAll = useCallback(
    async (items: readonly Conversation[]) => {
      const finished = items.filter((item) => item.state !== "running");
      if (finished.length === 0) return;
      const ok = await confirm({
        title: CHATS_TAB_COPY.clearTitle,
        message: CHATS_TAB_COPY.clearMessage(finished.length),
        confirmLabel: CHATS_TAB_COPY.deleteConfirm,
        destructive: true,
      });
      if (!ok) return;
      for (let start = 0; start < finished.length; start += BATCH) await run(finished.slice(start, start + BATCH));
    },
    [run],
  );

  return { remove, removeAll, busy: isPending };
}

/** The server accepts this many chats per request. */
const BATCH = 100;
