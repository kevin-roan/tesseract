import { useQueryClient } from "@tanstack/react-query";
import type { Inbox } from "@tesseract/protocol";
import { useMemo } from "react";
import { DATA_KEYS, useApiClient } from "../../../app/data";
import { AGENTS_QUERY_KEYS } from "../../agents/constants";
import { INBOX_QUERY_KEY } from "../constants";

export function useInboxListCache() {
  const queryClient = useQueryClient();
  const baseUrl = useApiClient()?.baseUrl ?? "none";
  return useMemo(() => {
    const key = DATA_KEYS.api(baseUrl, ...INBOX_QUERY_KEY);
    return {
      /** Changes the loaded list; a fetch already on its way is dropped, it would bring the old one back. */
      update: async (change: (inbox: Inbox) => Inbox) => {
        await queryClient.cancelQueries({ queryKey: key }, { revert: false });
        queryClient.setQueryData<Inbox>(key, (inbox) => (inbox ? change(inbox) : inbox));
      },
      refresh: () => void queryClient.invalidateQueries({ queryKey: DATA_KEYS.api(baseUrl, ...AGENTS_QUERY_KEYS.inbox) }),
    };
  }, [queryClient, baseUrl]);
}
