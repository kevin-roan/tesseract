import { useApiQuery } from "../../../app/data";
import { DETAILS_INTERVAL_MS, INBOX_LIMIT } from "../../agents/constants";
import { INBOX_QUERY_KEY } from "../constants";

export function useInbox() {
  return useApiQuery(INBOX_QUERY_KEY, (client, signal) => client.inbox({ limit: INBOX_LIMIT }, { signal }), { refetchInterval: DETAILS_INTERVAL_MS });
}
