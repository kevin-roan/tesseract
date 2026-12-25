import type { SessionMessage } from "@tesseract/protocol";
import { useApiQuery } from "../../../app/data";
import { AGENTS_QUERY_KEYS, SESSION_LIVE_INTERVAL_MS } from "../constants";

const NO_MESSAGES: readonly SessionMessage[] = [];

/** What was said in a Claude Code session, also one started outside Tesseract; null loads nothing. */
export function useSessionMessages(sessionId: string | null, live = false) {
  const query = useApiQuery(AGENTS_QUERY_KEYS.sessionMessages(sessionId ?? ""), (client, signal) => client.sessionMessages(sessionId!, { signal }), {
    enabled: sessionId !== null,
    refetchInterval: live ? SESSION_LIVE_INTERVAL_MS : false,
  });
  return {
    messages: query.data?.messages ?? NO_MESSAGES,
    truncated: query.data?.truncated ?? false,
    loading: query.isLoading,
    error: query.data ? null : query.error,
    reload: query.refetch,
  };
}
