import type { MarkInboxRead } from "@tesseract/protocol";
import { useCallback } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { showToast } from "../../../components/Toast";
import { INBOX_LABELS } from "../labels";
import { markInboxRead } from "../model";
import { useInboxListCache } from "./use-inbox-list-cache";

export function useMarkInboxRead(): (body: MarkInboxRead) => Promise<void> {
  const client = useApiClient();
  const cache = useInboxListCache();
  return useCallback(
    async (body) => {
      if (!client) return;
      await cache.update((inbox) => markInboxRead(inbox, body, new Date().toISOString()));
      try {
        await client.markInboxRead(body);
      } catch (error) {
        showToast(INBOX_LABELS.markFailed(describeError(error)));
      }
      cache.refresh();
    },
    [client, cache],
  );
}
